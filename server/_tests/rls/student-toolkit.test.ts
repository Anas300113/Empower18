/**
 * Genuine disposable-PostgreSQL RLS tests for the student toolkit tables.
 *
 * Set TEST_DATABASE_URL to a disposable loopback-only PostgreSQL database whose
 * checked-in migrations have been applied. This suite refuses remote databases.
 */
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import postgres from "postgres";

const TEST_DB_URL = process.env.TEST_DATABASE_URL;
if (TEST_DB_URL) {
  const host = new URL(TEST_DB_URL).hostname.replace(/^\[|\]$/g, "");
  if (!["localhost", "127.0.0.1", "::1"].includes(host))
    throw new Error("Student toolkit RLS tests require a loopback disposable database");
}

const describeWithDatabase = describe.skipIf(!TEST_DB_URL);
const ROLLBACK = Symbol("rollback student toolkit fixtures");

type Subject = "studentA" | "studentB" | "admin";

type Ids = {
  studentA: string;
  studentB: string;
  admin: string;
  cvA: string;
  cvB: string;
  pathwayA: string;
  pathwayB: string;
  resourcePublished: string;
  resourceDraft: string;
  mentoringA: string;
  mentoringB: string;
};

async function withUser(subject: Subject, run: (tx: postgres.TransactionSql, ids: Ids) => Promise<void>) {
  if (!TEST_DB_URL) throw new Error("TEST_DATABASE_URL is required");
  const sql = postgres(TEST_DB_URL, { max: 1 });
  const ids: Ids = {
    studentA: randomUUID(),
    studentB: randomUUID(),
    admin: randomUUID(),
    cvA: randomUUID(),
    cvB: randomUUID(),
    pathwayA: randomUUID(),
    pathwayB: randomUUID(),
    resourcePublished: randomUUID(),
    resourceDraft: randomUUID(),
    mentoringA: randomUUID(),
    mentoringB: randomUUID(),
  };
  try {
    try {
      await sql.begin(async tx => {
        await tx`
          INSERT INTO auth.users (id, email, raw_user_meta_data)
          VALUES
            (${ids.studentA}, ${`toolkit-${ids.studentA}@test.invalid`}, '{}'::jsonb),
            (${ids.studentB}, ${`toolkit-${ids.studentB}@test.invalid`}, '{}'::jsonb),
            (${ids.admin}, ${`toolkit-${ids.admin}@test.invalid`}, '{}'::jsonb)
        `;
        await tx`
          INSERT INTO public.user_roles (user_id, role)
          VALUES
            (${ids.studentA}, 'student'),
            (${ids.studentB}, 'student'),
            (${ids.admin}, 'admin')
        `;
        await tx`
          INSERT INTO public.cv_documents (id, user_id, title, content)
          VALUES
            (${ids.cvA}, ${ids.studentA}, 'A CV', '{}'::jsonb),
            (${ids.cvB}, ${ids.studentB}, 'B CV', '{}'::jsonb)
        `;
        await tx`
          INSERT INTO public.pathway_plans (id, user_id, title, steps)
          VALUES
            (${ids.pathwayA}, ${ids.studentA}, 'A pathway', '[]'::jsonb),
            (${ids.pathwayB}, ${ids.studentB}, 'B pathway', '[]'::jsonb)
        `;
        await tx`
          INSERT INTO public.curated_resources
            (id, kind, title, summary, official_url, source_url, is_published)
          VALUES
            (${ids.resourcePublished}, 'career', 'Published resource', 'Public', 'https://example.com/published', 'https://example.com/published', true),
            (${ids.resourceDraft}, 'career', 'Draft resource', 'Private', 'https://example.com/draft', 'https://example.com/draft', false)
        `;
        await tx`
          INSERT INTO public.mentoring_requests (id, user_id, request_type, message)
          VALUES
            (${ids.mentoringA}, ${ids.studentA}, 'career', 'A request'),
            (${ids.mentoringB}, ${ids.studentB}, 'career', 'B request')
        `;
        await tx.unsafe("SET LOCAL ROLE authenticated");
        await tx`SELECT set_config('request.jwt.claims', ${JSON.stringify({ sub: ids[subject], role: "authenticated" })}, true)`;
        await run(tx, ids);
        throw ROLLBACK;
      });
    } catch (error) {
      if (error !== ROLLBACK) throw error;
    }
  } finally {
    await sql.end();
  }
}

describeWithDatabase("RLS — student toolkit ownership and publication", () => {
  it("isolates UCAS reads, edits and deletes, even in the same draft slot", async () => {
    await withUser("studentA", async (tx, ids) => {
      await tx`INSERT INTO ucas_drafts (user_id,slot,title) VALUES (${ids.studentA},1,'Private')`;
      expect(await tx`SELECT title FROM ucas_drafts`).toMatchObject([{ title: "Private" }]);
      await tx`SELECT set_config('request.jwt.claims', ${JSON.stringify({sub:ids.studentB,role:"authenticated"})}, true)`;
      expect(await tx`SELECT title FROM ucas_drafts`).toHaveLength(0);
      expect(await tx`UPDATE ucas_drafts SET title='Edited' RETURNING id`).toHaveLength(0);
      expect(await tx`DELETE FROM ucas_drafts RETURNING id`).toHaveLength(0);
    });
  });

  it("rejects a UCAS draft created for another student", async () => {
    await expect(withUser("studentA", async (tx, ids) => {
      await tx`INSERT INTO ucas_drafts (user_id,slot,title) VALUES (${ids.studentB},1,'Foreign')`;
    })).rejects.toMatchObject({code:"42501"});
  });

  it("isolates CV and pathway records between students", async () => {
    await withUser("studentA", async (tx, ids) => {
      expect((await tx`SELECT id FROM public.cv_documents`).map(row => row.id)).toEqual([ids.cvA]);
      expect((await tx`SELECT id FROM public.pathway_plans`).map(row => row.id)).toEqual([ids.pathwayA]);
      expect((await tx`UPDATE public.cv_documents SET title = 'changed' WHERE id = ${ids.cvB} RETURNING id`)).toHaveLength(0);
      expect((await tx`UPDATE public.pathway_plans SET title = 'changed' WHERE id = ${ids.pathwayB} RETURNING id`)).toHaveLength(0);
    });
  });

  it("exposes published resources but prevents student writes", async () => {
    await withUser("studentA", async (tx, ids) => {
      expect(
        (
          await tx`
            SELECT id
            FROM public.curated_resources
            WHERE id IN (${ids.resourcePublished}, ${ids.resourceDraft})
            ORDER BY id
          `
        ).map(row => row.id)
      ).toEqual([ids.resourcePublished]);
      await expect(tx`
        INSERT INTO public.curated_resources (kind, title, summary, official_url, source_url, is_published)
        VALUES ('learning', 'Student resource', 'x', 'https://example.com/x', 'https://example.com/x', true)
      `).rejects.toThrow();
    });
  });

  it("prevents a student from approving their own mentoring request", async () => {
    await withUser("studentA", async (tx, ids) => {
      expect((await tx`SELECT id FROM public.mentoring_requests`).map(row => row.id)).toEqual([ids.mentoringA]);
      expect((await tx`
        UPDATE public.mentoring_requests
        SET status = 'approved', reviewed_by = ${ids.studentA}, reviewed_at = now(), review_reason = 'self approved'
        WHERE id = ${ids.mentoringA}
        RETURNING id
      `)).toHaveLength(0);
    });
  });

  it("allows an administrator to review a pending mentoring request", async () => {
    await withUser("admin", async (tx, ids) => {
      expect((await tx`
        UPDATE public.mentoring_requests
        SET status = 'approved', reviewed_by = ${ids.admin}, reviewed_at = now(), review_reason = 'approved by staff'
        WHERE id = ${ids.mentoringA} AND status = 'pending'
        RETURNING status, reviewed_by
      `)).toEqual([{ status: "approved", reviewed_by: ids.admin }]);
    });
  });
});
