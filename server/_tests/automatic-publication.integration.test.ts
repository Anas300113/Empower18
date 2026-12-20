import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  type DisposableDb,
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
  let disposable: DisposableDb;
  beforeAll(async () => {
    disposable = await createDisposableDatabase();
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
  });
  afterAll(async () => {
    await disposable?.drop();
  });

  it("publishes eligible records and keeps unsafe records out of the public catalogue", async () => {
    const previousDatabaseUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = disposable.databaseUrl;
    const sourceId = randomUUID();
    const userId = randomUUID();

    try {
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
                  countryCode: "GB",
                  minAge: 16,
                  maxAge: 18,
                  applicationDeadlineAt: new Date(Date.now() + 30 * 86400000).toISOString(),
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
                  countryCode: "GB",
                  minAge: 16,
                  maxAge: 18,
                  applicationDeadlineAt: new Date(Date.now() + 30 * 86400000).toISOString(),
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

      const { getDb } = await import("../db");
      const { opportunitySources, opportunities, savedOpportunities } =
        await import("../../drizzle/schema");
      const { syncOpportunitySource } = await import(
        "../_core/connectors/ingestion"
      );
      const {
        getPublicCatalogueSummary,
        getPublishedOpportunity,
        listPublishedOpportunities,
        listSavedOpportunities,
      } = await import("../db/opportunities");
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
      const beyondLastPage = await listPublishedOpportunities({
        page: 2,
        pageSize: 1,
      });
      expect(beyondLastPage.items).toHaveLength(0);
      expect(beyondLastPage.total).toBe(1);

      await db.insert(opportunities).values({
        title: "Expired apprenticeship",
        description: "This expired record must never enter public results.",
        type: "apprenticeship",
        status: "published",
        isPublished: true,
        sourceId,
        sourceRecordId: "expired-1",
        canonicalUrl: "https://jobs.acme.example/jobs/expired-1",
        applicationDeadlineAt: new Date(Date.now() - 60_000),
        minAge: 16,
        maxAge: 18,
        verifiedAt: new Date(),
        verificationEvidence: "Verified before the application deadline.",
        autoPublishedAt: new Date(),
        nextReviewAt: new Date(Date.now() + 86_400_000),
      });

      const summary = await getPublicCatalogueSummary();
      expect(summary.total).toBe(1);
      expect(summary.soonest).toEqual([
        expect.objectContaining({
          id: eligible?.id,
          title: "Engineering apprenticeship",
          sourceName: "Integration employer feed",
          sourceLastChecked: expect.any(Date),
          verifiedAt: expect.any(Date),
          canonicalUrl: "https://jobs.acme.example/jobs/eligible-1",
        }),
      ]);
      await disposable.sql`
        INSERT INTO auth.users (id, email, raw_user_meta_data)
        VALUES (${userId}, ${`student-${userId}@example.test`}, '{}'::jsonb)
      `;
      await db.insert(savedOpportunities).values({
        userId,
        opportunityId: eligible!.id,
      });
      const expiredResults = await listPublishedOpportunities({
        search: "Expired apprenticeship",
      });
      expect(expiredResults.total).toBe(0);

      await disposable.sql`
        UPDATE public.opportunities
        SET next_review_at = now() - interval '1 minute'
        WHERE source_id = ${sourceId} AND source_record_id = 'eligible-1'
      `;
      await disposable.sql`
        INSERT INTO listing_submissions (origin, status, payload, permission_confirmed, reviewed_at, source_id, opportunity_id)
        VALUES ('partner', 'verified', '{}', true, now(), ${sourceId}, ${eligible!.id})
      `;
      const skipped = await syncOpportunitySource(source, "greenhouse");
      expect(skipped.status).toBe("success");
      const [untouched] = await disposable.sql`
        SELECT next_review_at < now() AS overdue FROM opportunities WHERE id = ${eligible!.id}
      `;
      expect(untouched.overdue).toBe(true);
      await disposable.sql`DELETE FROM listing_submissions WHERE opportunity_id = ${eligible!.id}`;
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

      const { suppressOpportunityForTakedown } = await import(
        "../db/opportunities"
      );
      const beforeTakedown = eligible!.description;
      const suppressed = await suppressOpportunityForTakedown(
        userId,
        eligible!.id,
        "Rights-holder removal request received."
      );
      expect(suppressed.takedownSuppressedAt).toBeInstanceOf(Date);
      expect(suppressed).toMatchObject({
        status: "closed",
        isPublished: false,
      });

      // The source continues returning the same record; it must remain closed
      // and suppressed rather than resetting to pending_review or publishing.
      const afterTakedownSync = await syncOpportunitySource(
        source,
        "greenhouse"
      );
      expect(afterTakedownSync.status).toBe("success");
      expect(afterTakedownSync.skippedCount).toBeGreaterThanOrEqual(1);
      const [afterTakedown] = await disposable.sql`
        SELECT status, is_published, takedown_suppressed_at,
               takedown_suppression_reason, description
        FROM public.opportunities
        WHERE id = ${eligible!.id}
      `;
      expect(afterTakedown).toMatchObject({
        status: "closed",
        is_published: false,
        takedown_suppression_reason: "Rights-holder removal request received.",
        description: beforeTakedown,
      });
      expect(afterTakedown.takedown_suppressed_at).not.toBeNull();
      expect(await getPublishedOpportunity(eligible!.id)).toBeNull();

      await disposable.sql`
        UPDATE public.opportunity_sources
        SET reliability_status = 'degraded'
        WHERE id = ${sourceId}
      `;
      const degradedListing = await listPublishedOpportunities({
        search: "Engineering apprenticeship",
      });
      expect(degradedListing.total).toBe(0);
      expect(await getPublishedOpportunity(eligible!.id)).toBeNull();
      expect((await getPublicCatalogueSummary()).total).toBe(0);
      const savedListing = await listSavedOpportunities(userId);
      expect(savedListing[0]?.availability).toBe("unavailable");
    } finally {
      const { closeDb } = await import("../db");
      await closeDb();
      process.env.DATABASE_URL = previousDatabaseUrl;
    }
  });
});
