import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyAllMigrations,
  createDisposableDatabase,
} from "./helpers/db-harness";

const TEST_DB_URL = process.env.TEST_DATABASE_URL;
if (TEST_DB_URL) {
  const host = new URL(TEST_DB_URL).hostname.replace(/^\[|\]$/g, "");
  if (!["localhost", "127.0.0.1", "::1"].includes(host))
    throw new Error(
      "Automatic publication tests require a loopback disposable database"
    );
}

const describeWithDatabase = describe.skipIf(!TEST_DB_URL);

afterEach(() => {
  vi.unstubAllGlobals();
});

describeWithDatabase("automatic publication ingestion", () => {
  it("publishes eligible records and keeps unsafe records out of the public catalogue", async () => {
    const disposable = await createDisposableDatabase();
    const previousDatabaseUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = disposable.databaseUrl;
    const sourceId = randomUUID();

    try {
      await disposable.sql.unsafe(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            CREATE ROLE anon NOLOGIN;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            CREATE ROLE authenticated NOLOGIN;
          END IF;
        END
        $$;
        CREATE SCHEMA IF NOT EXISTS auth;
        CREATE TABLE IF NOT EXISTS auth.users (
          id uuid PRIMARY KEY,
          email text UNIQUE,
          raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE OR REPLACE FUNCTION auth.uid()
        RETURNS uuid LANGUAGE sql STABLE AS $$
          SELECT NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
        $$;
      `);
      await applyAllMigrations(disposable.sql);
      await disposable.sql`
        INSERT INTO public.opportunity_sources
          (id, name, type, connector_id, connector_config,
           republishing_permission_evidence, auto_publish_enabled,
           auto_publish_review_days, approved_domains,
           approved_recruitment_provider_domains, reliability_status,
           is_active, manual_only, legitimate_empty_allowed)
        VALUES
          (${sourceId}, 'Integration employer feed', 'api', 'greenhouse',
           ${JSON.stringify({ boardToken: "integration-board" })}::jsonb,
           'Written permission for automated discovery publication.', true, 14,
           ${["acme.example"]}, ${["jobs.greenhouse.io"]}, 'healthy',
           true, false, false)
      `;

      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
          if (init?.method === "HEAD")
            return new Response(null, { status: 200 });
          const payload = {
            jobs: [
              {
                id: "eligible-1",
                title: "Engineering apprenticeship",
                absolute_url: "https://jobs.acme.example/jobs/eligible-1",
                content: "Paid training and a recognised qualification.",
                location: { name: "Warwick" },
                departments: [{ name: "Acme Engineering" }],
                updated_at: "2026-12-05T12:00:00.000Z",
                metadata: {
                  district: "Warwick",
                  minAge: 16,
                  maxAge: 18,
                  applicationDeadlineAt: "2027-01-05T12:00:00.000Z",
                  organisationWebsite: "https://www.acme.example",
                },
              },
              {
                id: "unsafe-1",
                title: "Suspicious opportunity",
                absolute_url: "https://acmee.example/jobs/unsafe-1",
                content: "This lookalike domain must not be published.",
                location: { name: "Warwick" },
                departments: [{ name: "Acme Engineering" }],
                updated_at: "2026-12-05T12:00:00.000Z",
                metadata: {
                  district: "Warwick",
                  minAge: 16,
                  maxAge: 18,
                  applicationDeadlineAt: "2027-01-05T12:00:00.000Z",
                },
              },
            ],
            meta: { total: 2 },
          };
          expect(String(input)).toContain("boards-api.greenhouse.io");
          return new Response(JSON.stringify(payload), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        })
      );

      const { getDb, closeDb } = await import("../db");
      const { opportunitySources, opportunities } = await import(
        "../../drizzle/schema"
      );
      const { syncOpportunitySource } = await import(
        "../_core/connectors/ingestion"
      );
      const { listPublishedOpportunities } = await import(
        "../db/opportunities"
      );
      const db = await getDb();
      if (!db) throw new Error("Database is not available");
      const [source] = await db
        .select()
        .from(opportunitySources)
        .where(eq(opportunitySources.id, sourceId))
        .limit(1);
      if (!source) throw new Error("Integration source was not created");

      const result = await syncOpportunitySource(source, "greenhouse");
      expect(result.status).toBe("success");

      const rows = await db
        .select()
        .from(opportunities)
        .where(eq(opportunities.sourceId, sourceId));
      const eligible = rows.find(row => row.sourceRecordId === "eligible-1");
      const unsafe = rows.find(row => row.sourceRecordId === "unsafe-1");
      expect(eligible).toMatchObject({
        status: "published",
        isPublished: true,
        verifiedBy: null,
      });
      expect(eligible?.autoPublishedAt).toBeInstanceOf(Date);
      expect(unsafe).toMatchObject({
        isPublished: false,
        verifiedBy: null,
      });
      expect(unsafe?.status).not.toBe("published");

      const publicCatalogue = await listPublishedOpportunities({
        search: "Engineering apprenticeship",
      });
      expect(publicCatalogue.items.map(item => item.sourceRecordId)).toContain(
        "eligible-1"
      );
      expect(
        publicCatalogue.items.map(item => item.sourceRecordId)
      ).not.toContain("unsafe-1");

      await disposable.sql`
        UPDATE public.opportunities
        SET next_review_at = now() - interval '1 minute'
        WHERE source_id = ${sourceId} AND source_record_id = 'eligible-1'
      `;
      const renewal = await syncOpportunitySource(source, "greenhouse");
      expect(renewal.status).toBe("success");
      const [renewed] = await disposable.sql`
        SELECT next_review_at, auto_published_at
        FROM public.opportunities
        WHERE source_id = ${sourceId} AND source_record_id = 'eligible-1'
      `;
      expect(
        new Date(String(renewed.next_review_at)).getTime()
      ).toBeGreaterThan(Date.now());
      expect(renewed.auto_published_at).not.toBeNull();
      await closeDb();
    } finally {
      process.env.DATABASE_URL = previousDatabaseUrl;
      await disposable.drop();
    }
  });
});
