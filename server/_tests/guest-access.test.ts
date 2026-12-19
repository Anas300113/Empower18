import { expect, it, describe, vi, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { appRouter } from "../routers";
import * as database from "../db/index";
import { makeContext } from "./helpers/context";
import { getTestDatabaseUrl } from "./helpers/db-harness";

const guest = appRouter.createCaller(makeContext(null));
const allowed = [
  "auth.logout",
  "auth.me",
  "intake.config",
  "intake.submit",
  "opportunities.filters",
  "opportunities.getById",
  "opportunities.list",
  "opportunities.related",
  "opportunities.summary",
  "profile.me",
  "resources.list",
  "system.health",
];

it("requires authentication before input parsing on every other procedure", async () => {
  const paths = Object.keys(appRouter._def.procedures);
  expect(paths.filter(path => allowed.includes(path)).sort()).toEqual(allowed);
  for (const path of paths.filter(path => !allowed.includes(path))) {
    const call = Reflect.get(guest, path);
    await expect(call(), path).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  }
});

function fields(row: object, expected: string) {
  expect(Object.keys(row).sort()).toEqual(expected.split(" ").sort());
}

it("exposes only anonymous identity, health, logout and filter data", async () => {
  expect(await guest.auth.me()).toBeNull();
  expect(await guest.profile.me()).toEqual({
    profile: null,
    studentProfile: null,
    roles: [],
  });
  expect(await guest.system.health({ timestamp: 0 })).toEqual({ ok: true });
  expect(await guest.auth.logout()).toEqual({ success: true });
  const filters = await guest.opportunities.filters();
  fields(filters, "categories districts routes types");
  for (const values of Object.values(filters)) {
    expect(values.length).toBeGreaterThan(0);
    for (const value of values) expect(typeof value).toBe("string");
  }
});

const listing =
  "id title description summary type category route location district townCity region countryCode deliveryMethod isRemoteEligible minAge maxAge educationRequirements qualificationRequirements requiredSkills salaryMin salaryMax compensationText applicationOpensAt applicationDeadlineAt startDateAt expiresAt externalApplicationUrl applicationInstructions canonicalUrl verifiedAt publishedAt organisationName organisationWebsite sourceName sourceOfficialUrl sourceLastChecked";

describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "public catalogue responses",
  () => {
    let sql: postgres.Sql;
    const source = randomUUID();
    const active = randomUUID(),
      other = randomUUID(),
      draft = randomUUID(),
      expired = randomUUID();
    beforeAll(async () => {
      sql = postgres(getTestDatabaseUrl(), { max: 1 });
      await sql`BEGIN`;
      vi.spyOn(database, "getDb").mockResolvedValue(drizzle(sql));
      await sql`INSERT INTO opportunity_sources(id,name,type,reliability_status,is_active)
      VALUES (${source},'Guest fixture','manual','healthy',true)`;
      for (const id of [active, other, draft, expired]) {
        await sql`INSERT INTO opportunities(id,title,description,type,status,is_published,source_id,source_record_id,canonical_url,
        external_application_url,application_deadline_at,verified_at,auto_published_at,verification_evidence,next_review_at)
        VALUES (${id},${source},'Guest fixture','internship',${id === draft ? "draft" : "published"},${id !== draft},${source},${id},
        ${"https://example.test/" + id},'https://example.test/apply',${new Date(Date.now() + (id === expired ? -1 : 1) * 86400000).toISOString()},now(),now(),'Private review',now()+interval '3 days')`;
      }
      for (const published of [true, false]) {
        await sql`INSERT INTO curated_resources(kind,title,summary,official_url,source_url,is_published)
        VALUES ('career',${source},'Public guide','https://example.test','https://example.test',${published})`;
      }
    });
    afterAll(async () => {
      vi.restoreAllMocks();
      if (sql) await sql`ROLLBACK`.finally(() => sql.end());
    });

    it("limits list, detail and related results to published public fields", async () => {
      const result = await guest.opportunities.list({ search: source });
      fields(result, "items total page pageSize");
      expect(result.items.map(row => row.id).sort()).toEqual(
        [active, other].sort()
      );
      expect(result.total).toBe(2);
      for (const row of result.items) fields(row, listing);
      const detail = await guest.opportunities.getById({ id: active });
      expect(detail?.id).toBe(active);
      expect(detail?.jobPosting).toBeNull();
      fields(detail!, listing + " jobPosting");
      const related = await guest.opportunities.related({ id: active });
      expect(related.map(row => row.id)).toContain(other);
      for (const row of related) fields(row, listing);
      for (const id of [draft, expired]) {
        expect(await guest.opportunities.getById({ id })).toBeNull();
        expect(await guest.opportunities.related({ id })).toEqual([]);
        expect(related.map(row => row.id)).not.toContain(id);
      }
    });
    it("excludes unpublished and expired records from the public summary", async () => {
      const result = await guest.opportunities.summary();
      fields(result, "total asOf soonest");
      expect(
        result.soonest
          .filter(row => row.title === source)
          .map(row => row.id)
          .sort()
      ).toEqual([active, other].sort());
      for (const row of result.soonest)
        fields(
          row,
          "id title organisationName location district townCity region countryCode isRemoteEligible minAge maxAge applicationDeadlineAt canonicalUrl externalApplicationUrl verifiedAt sourceName sourceOfficialUrl sourceLastChecked"
        );
    });
    it("returns only published guides without review internals", async () => {
      const rows = await guest.resources.list({ kind: "career" });
      expect(rows.filter(row => row.title === source)).toHaveLength(1);
      for (const row of rows)
        fields(
          row,
          "id kind title summary organisation officialUrl sourceUrl eligibility location route tags reviewedAt"
        );
    });
  }
);
