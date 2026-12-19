import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { getAccountDataExport } from "../../db/account";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const DATABASE_URL = process.env.DATABASE_URL;
if (TEST_DATABASE_URL && DATABASE_URL && TEST_DATABASE_URL !== DATABASE_URL) {
  throw new Error(
    "Account export integration tests require DATABASE_URL to equal the disposable TEST_DATABASE_URL."
  );
}
if (TEST_DATABASE_URL) {
  const host = new URL(TEST_DATABASE_URL).hostname.replace(/^\[|\]$/g, "");
  if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
    throw new Error(
      "Account export integration tests refuse remote databases; use disposable loopback-only PostgreSQL."
    );
  }
}

const databaseEnabled = Boolean(TEST_DATABASE_URL && DATABASE_URL);
const describeWithDatabase = describe.skipIf(!databaseEnabled);

const exportedUserIdTables = [
  "profiles",
  "student_profiles",
  "saved_opportunities",
  "student_applications",
  "cv_documents",
  "ucas_drafts",
  "pathway_plans",
  "mentoring_requests",
  "display_preferences",
  "notification_preferences",
  "notifications",
  "resumes",
] as const;

const excludedUserIdTables: Record<string, string> = {
  user_roles:
    "server-managed authorization metadata is not student profile or activity data",
  notification_outbox:
    "transient delivery-queue state is operational; persistent student-facing notifications are exported separately",
};

type StudentFixture = {
  user: string;
  profile: string;
  studentProfile: string;
  opportunity: string;
  savedOpportunity: string;
  application: string;
  task: string;
  event: string;
  cv: string;
  pathway: string;
  mentoring: string;
  preference: string;
  notification: string;
  resume: string;
};

function makeStudentFixture(): StudentFixture {
  return {
    user: randomUUID(),
    profile: randomUUID(),
    studentProfile: randomUUID(),
    opportunity: randomUUID(),
    savedOpportunity: randomUUID(),
    application: randomUUID(),
    task: randomUUID(),
    event: randomUUID(),
    cv: randomUUID(),
    pathway: randomUUID(),
    mentoring: randomUUID(),
    preference: randomUUID(),
    notification: randomUUID(),
    resume: randomUUID(),
  };
}

const idsA = makeStudentFixture();
const idsB = makeStudentFixture();
const createdIds = [idsA, idsB];
const sql = databaseEnabled
  ? postgres(TEST_DATABASE_URL!, { max: 1 })
  : null;

afterAll(async () => {
  if (!sql) return;
  try {
    await sql`
      DELETE FROM public.application_events
      WHERE application_id IN (${idsA.application}, ${idsB.application})
    `;
    await sql`
      DELETE FROM auth.users
      WHERE id IN (${idsA.user}, ${idsB.user})
    `;
    await sql`
      DELETE FROM public.opportunities
      WHERE id IN (${idsA.opportunity}, ${idsB.opportunity})
    `;
  } finally {
    await sql.end();
  }
});

describeWithDatabase("account data export — disposable database", () => {
  it("exports every owner table and excludes every other student's fixture IDs", async () => {
    if (!sql) throw new Error("Disposable test database is unavailable");
    const fixtures = createdIds;

    await sql`
      INSERT INTO auth.users (id, email, raw_user_meta_data)
      VALUES
        (${idsA.user}, ${`export-${idsA.user}@test.invalid`}, '{}'::jsonb),
        (${idsB.user}, ${`export-${idsB.user}@test.invalid`}, '{}'::jsonb)
    `;
    await sql`
      INSERT INTO public.profiles (id, user_id, display_name)
      VALUES
        (${idsA.profile}, ${idsA.user}, 'Export Student A'),
        (${idsB.profile}, ${idsB.user}, 'Export Student B')
    `;
    await sql`
      INSERT INTO public.student_profiles (id, user_id, district)
      VALUES
        (${idsA.studentProfile}, ${idsA.user}, 'A district'),
        (${idsB.studentProfile}, ${idsB.user}, 'B district')
    `;
    await sql`
      INSERT INTO public.opportunities
        (id, title, description, type, status, is_published, external_application_url, canonical_url)
      VALUES
        (${idsA.opportunity}, 'Export opportunity A', 'Public listing A', 'internship', 'published', true, 'https://example.com/a', 'https://example.com/listing-a'),
        (${idsB.opportunity}, 'Export opportunity B', 'Public listing B', 'internship', 'published', true, 'https://example.com/b', 'https://example.com/listing-b')
    `;
    await sql`
      INSERT INTO public.saved_opportunities (id, user_id, opportunity_id, notes)
      VALUES
        (${idsA.savedOpportunity}, ${idsA.user}, ${idsA.opportunity}, 'A saved note'),
        (${idsB.savedOpportunity}, ${idsB.user}, ${idsB.opportunity}, 'B saved note')
    `;
    await sql`
      INSERT INTO public.student_applications (id, user_id, opportunity_id, notes)
      VALUES
        (${idsA.application}, ${idsA.user}, ${idsA.opportunity}, 'A application note'),
        (${idsB.application}, ${idsB.user}, ${idsB.opportunity}, 'B application note')
    `;
    await sql`
      INSERT INTO public.application_tasks (id, application_id, title)
      VALUES
        (${idsA.task}, ${idsA.application}, 'A application task'),
        (${idsB.task}, ${idsB.application}, 'B application task')
    `;
    await sql`
      INSERT INTO public.application_events (id, application_id, stage, changed_by, reason)
      VALUES
        (${idsA.event}, ${idsA.application}, 'interested', ${idsA.user}, 'A stage event'),
        (${idsB.event}, ${idsB.application}, 'interested', ${idsB.user}, 'B stage event')
    `;
    await sql`
      INSERT INTO public.ucas_drafts (user_id, slot, title, motivation)
      VALUES
        (${idsA.user}, 1, 'First choice', 'A private statement'),
        (${idsB.user}, 1, 'Second choice', 'B private statement')
    `;
    await sql`
      INSERT INTO public.cv_documents (id, user_id, title, content)
      VALUES
        (${idsA.cv}, ${idsA.user}, 'A CV', '{"marker":"A CV content"}'::jsonb),
        (${idsB.cv}, ${idsB.user}, 'B CV', '{"marker":"B CV content"}'::jsonb)
    `;
    await sql`
      INSERT INTO public.pathway_plans (id, user_id, title)
      VALUES
        (${idsA.pathway}, ${idsA.user}, 'A pathway'),
        (${idsB.pathway}, ${idsB.user}, 'B pathway')
    `;
    await sql`
      INSERT INTO public.mentoring_requests (id, user_id, request_type, message)
      VALUES
        (${idsA.mentoring}, ${idsA.user}, 'career', 'A mentoring request'),
        (${idsB.mentoring}, ${idsB.user}, 'career', 'B mentoring request')
    `;
    await sql`
      INSERT INTO public.display_preferences (user_id, calm_mode, large_text)
      VALUES (${idsA.user}, true, false), (${idsB.user}, false, true)
    `;
    await sql`
      INSERT INTO public.notification_preferences (id, user_id)
      VALUES
        (${idsA.preference}, ${idsA.user}),
        (${idsB.preference}, ${idsB.user})
    `;
    await sql`
      INSERT INTO public.notifications (id, user_id, type, title, content)
      VALUES
        (${idsA.notification}, ${idsA.user}, 'system', 'A notification', 'A notification content'),
        (${idsB.notification}, ${idsB.user}, 'system', 'B notification', 'B notification content')
    `;
    await sql`
      INSERT INTO public.resumes
        (id, user_id, file_name, storage_path, content_type, file_size_bytes)
      VALUES
        (${idsA.resume}, ${idsA.user}, 'a.pdf', ${`private/${idsA.user}/a.pdf`}, 'application/pdf', 101),
        (${idsB.resume}, ${idsB.user}, 'b.pdf', ${`private/${idsB.user}/b.pdf`}, 'application/pdf', 202)
    `;

    const exported = await getAccountDataExport(idsA.user);
    const serialized = JSON.stringify(exported);
    const expectedOwnerRecordIds = [
      idsA.profile,
      idsA.studentProfile,
      idsA.opportunity,
      idsA.savedOpportunity,
      idsA.application,
      idsA.task,
      idsA.event,
      idsA.cv,
      idsA.pathway,
      idsA.mentoring,
      idsA.preference,
      idsA.notification,
      idsA.resume,
    ];
    const foreignRecordIds = [
      idsB.user,
      idsB.profile,
      idsB.studentProfile,
      idsB.opportunity,
      idsB.savedOpportunity,
      idsB.application,
      idsB.task,
      idsB.event,
      idsB.cv,
      idsB.pathway,
      idsB.mentoring,
      idsB.preference,
      idsB.notification,
      idsB.resume,
    ];

    expect(exported.format).toBe("empower18-account-export");
    expect(exported.version).toBe(1);
    expect(exported.displayPreferences).toEqual([
      { userId: idsA.user, calmMode: true, largeText: false },
    ]);
    for (const id of expectedOwnerRecordIds) expect(serialized).toContain(id);
    for (const id of foreignRecordIds) expect(serialized).not.toContain(id);
    expect(serialized).toContain("A CV content");
    expect(exported.ucasDrafts).toMatchObject([
      { userId: idsA.user, motivation: "A private statement" },
    ]);
    expect(serialized).not.toContain("B private statement");
    expect(serialized).not.toContain("B CV content");
    expect(serialized).not.toContain("private/");
    expect(serialized).not.toContain("storagePath");
  });

  it("accounts for every public table with a user_id column", async () => {
    if (!sql) throw new Error("Disposable test database is unavailable");
    const rows = await sql<{ table_name: string }[]>`
      SELECT table_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = 'user_id'
      GROUP BY table_name
      ORDER BY table_name
    `;
    const actualTables = rows.map(row => row.table_name).sort();
    const accountedTables = [
      ...exportedUserIdTables,
      ...Object.keys(excludedUserIdTables),
    ].sort();

    expect(actualTables).toEqual(accountedTables);
    expect(Object.values(excludedUserIdTables).every(reason => reason.length > 20)).toBe(true);
  });
});
