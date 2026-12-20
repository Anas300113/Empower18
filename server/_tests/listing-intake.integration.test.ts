import { randomUUID } from "node:crypto";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { csvColumns } from "../../shared/intake";
import { getSql } from "../db";
import { appRouter } from "../routers";
import { disposableUrl } from "./helpers/disposable-url";
import { makeContext } from "./helpers/context";
import { ADMIN_USER, STUDENT_A } from "./helpers/fixtures";
import { verifySubmission } from "../_core/turnstile";

const actor = randomUUID(),
  sourceId = randomUUID();
const admin = appRouter.createCaller(makeContext({ ...ADMIN_USER, id: actor }));
const guest = appRouter.createCaller(makeContext(null)).intake;
const future = new Date(Date.now() + 86400000).toISOString();
const review = {
  sourceId,
  nextReviewAt: future,
  evidence: "Checked UK employer permission and source",
  permissionChecked: true as const,
};
const listing = {
  employer: "Test",
  title: actor,
  description: "Disposable integration test",
  type: "internship" as const,
  location: "York",
  minAge: 16,
  maxAge: 18,
  deadline: future,
  canonicalUrl: "https://jobs.example.test/" + actor,
  applicationUrl: "https://apply.example.test/" + actor,
};
const input = {
  listing,
  permissionConfirmed: true as const,
  token: randomUUID(),
  contactEmail: actor + "@example.test",
};
function challenge(hostname = "example.test") {
  vi.stubEnv("TURNSTILE_SITE_KEY", "test")
    .stubEnv("TURNSTILE_SECRET_KEY", "test")
    .stubEnv("TURNSTILE_HOSTNAME", "example.test");
  const request = vi.fn(async () =>
    Response.json({ success: true, hostname, action: "listing_intake" })
  );
  vi.stubGlobal("fetch", request);
  return request;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("fails closed without keys and checks permission before sending a token", async () => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  expect(await guest.config()).toEqual({ siteKey: null });
  await expect(guest.submit(input)).rejects.toMatchObject({
    code: "SERVICE_UNAVAILABLE",
  });
  const request = challenge();
  await expect(
    guest.submit({ ...input, permissionConfirmed: false as never })
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  expect(request).not.toHaveBeenCalled();
});
it("rejects a different challenge host and throttles repeated attempts before calling Cloudflare", async () => {
  const request = challenge("other.test");
  for (let i = 0; i < 5; i++)
    await expect(verifySubmission("token", actor)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  await expect(verifySubmission("token", actor)).rejects.toMatchObject({
    code: "TOO_MANY_REQUESTS",
  });
  expect(request).toHaveBeenCalledTimes(5);
});
it("denies the queue and import to students", async () => {
  const student = appRouter.createCaller(makeContext(STUDENT_A)).intake;
  await expect(student.queue()).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(student.partner({ review, csv: "x" })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
});
describe.skipIf(!process.env.TEST_DATABASE_URL)("listing intake", () => {
  let sql: NonNullable<Awaited<ReturnType<typeof getSql>>>;
  beforeAll(async () => {
    if (
      disposableUrl(process.env.TEST_DATABASE_URL) !== process.env.DATABASE_URL
    )
      throw new Error("Disposable database required");
    sql = (await getSql())!;
    await sql`INSERT INTO auth.users(id,email) VALUES (${actor},${input.contactEmail})`;
    await sql`INSERT INTO opportunity_sources(id,name,type,is_active,reliability_status,rights_holder_name,permission_evidence_reference,permission_granted_at,republishing_permission_evidence,approved_domains,approved_recruitment_provider_domains) VALUES (${sourceId},${actor},'manual',true,'healthy','Test','ref',now(),'test permission',ARRAY['jobs.example.test'],ARRAY['apply.example.test'])`;
  });
  afterAll(async () => {
    if (!sql) return;
    await sql`DELETE FROM admin_audit_logs WHERE actor_user_id=${actor}`;
    await sql`DELETE FROM listing_submissions WHERE contact_email=${input.contactEmail} OR source_id=${sourceId}`;
    await sql`DELETE FROM opportunities WHERE source_id=${sourceId}`;
    await sql`DELETE FROM opportunity_sources WHERE id=${sourceId}`;
    await sql`DELETE FROM auth.users WHERE id=${actor}`;
    await sql.end();
  });
  const items = () =>
    sql`SELECT status,is_published FROM opportunities WHERE source_id=${sourceId}`;
  it("queues privately and allows only one concurrent decision", async () => {
    challenge();
    expect(await guest.submit(input)).toEqual({ received: true });
    const row = (await admin.intake.queue()).rows.find(
      item => item.contactEmail === input.contactEmail
    )!;
    expect(row.status).toBe("pending");
    expect(await items()).toHaveLength(0);
    const decide = () => admin.intake.verify({ id: row.id, review });
    const decisions = await Promise.allSettled([decide(), decide()]);
    expect(decisions.filter(item => item.status === "fulfilled")).toHaveLength(
      1
    );
    expect(await items()).toEqual([
      { status: "pending_review", is_published: false },
    ]);
  });
  it("validates every row before committing and rejects stale, duplicate or unapproved imports", async () => {
    const csv = [
      csvColumns.join(","),
      ...[1, 2].map(i =>
        [
          i,
          ...Object.values(listing).map(v =>
            typeof v === "string" && v.startsWith("https") ? v + i : v
          ),
        ].join(",")
      ),
    ].join("\n");
    const run = (data: string, previewId?: string) =>
      admin.intake.partner({ review, csv: data, previewId });
    const preview = await run(csv);
    expect(preview.rows).toHaveLength(2);
    const id = preview.previewId!;
    await expect(run(csv.replace("York", "London"), id)).rejects.toThrow(
      /Preview/
    );
    await expect(
      run(
        csv.replace(
          "apply.example.test/" + actor + "2",
          "other.example.test/2"
        ),
        id
      )
    ).rejects.toThrow(/domains/);
    await expect(
      run(csv.replace(future, "2020-01-01T00:00:00Z"), id)
    ).rejects.toThrow(/publish/);
    await expect(run(csv.replace("York", "=1+1"))).rejects.toThrow(/formula/);
    expect(await items()).toHaveLength(1);
    await run(csv, id);
    await expect(run(csv, id)).rejects.toThrow(/already exists/);
    expect((await items()).filter(item => !item.is_published)).toHaveLength(3);
  });
  it("blocks publication after permission is withdrawn", async () => {
    const [row] =
      await sql`SELECT id FROM opportunities WHERE source_id=${sourceId} LIMIT 1`;
    await sql`UPDATE opportunity_sources SET permission_granted_at=NULL WHERE id=${sourceId}`;
    await expect(
      admin.admin.opportunities.approveAndPublish({ id: row.id })
    ).rejects.toThrow(/permission/);
  });
});
