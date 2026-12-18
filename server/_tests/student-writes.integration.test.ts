import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getSql } from "../db";
import { getNotificationPreferences } from "../db/notifications";
import { getDisplayPreferences, importDisplayPreferences, updateDisplayPreference } from "../db/display-preferences";
import {
  getProfileByUserId,
  getStudentProfileByUserId,
  upsertProfile,
  upsertStudentProfile,
} from "../db/profile";
import { updateApplicationStage } from "../db/applications";
import { disposableUrl } from "./helpers/disposable-url";

describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "overlapping student writes",
  () => {
    const user = randomUUID();
    const opening = randomUUID();
    const application = randomUUID();

    beforeAll(async () => {
      if (
        disposableUrl(process.env.TEST_DATABASE_URL) !==
        process.env.DATABASE_URL
      )
        throw new Error("Test database mismatch");
      const sql = (await getSql())!;
      await sql`INSERT INTO auth.users (id,email) VALUES (${user},${user + "@example.test"})`;
      await sql`INSERT INTO opportunities(id,title,description,type) VALUES (${opening},'Concurrent test','Local fixture','internship')`;
      await sql`INSERT INTO student_applications(id,user_id,opportunity_id) VALUES (${application},${user},${opening})`;
    });

    it("keeps the winning import and merges concurrent edits to different settings", async () => {
      expect(await getDisplayPreferences(user)).toBeNull();
      const [first, second] = await Promise.all([
        importDisplayPreferences(user,{calmMode:true,largeText:false}),
        importDisplayPreferences(user,{calmMode:false,largeText:true}),
      ]);
      expect(first).toEqual(second);
      expect(first.calmMode).not.toBe(first.largeText);
      await Promise.all([
        updateDisplayPreference(user,"calmMode",false),
        updateDisplayPreference(user,"largeText",false),
      ]);
      expect(await importDisplayPreferences(user,{calmMode:true,largeText:true})).toEqual({calmMode:false,largeText:false});
      expect(await getDisplayPreferences(user)).toEqual({calmMode:false,largeText:false});
    });

    afterAll(async () => {
      const sql = await getSql();
      if (
        !sql ||
        disposableUrl(process.env.TEST_DATABASE_URL) !==
          process.env.DATABASE_URL
      )
        return;
      await sql`DELETE FROM opportunities WHERE id=${opening}`;
      await sql`DELETE FROM auth.users WHERE id=${user}`;
      await sql.end();
    });

    it("returns the same preference record to concurrent first readers", async () => {
      const results = await Promise.all(
        Array.from({ length: 8 }, () => getNotificationPreferences(user))
      );
      expect(new Set(results.map(row => row.id)).size).toBe(1);
      expect(results[0].opportunityGoLiveOptIn).toBe(false);
    });

    it("preserves disjoint profile fields created at the same time", async () => {
      await Promise.all([
        upsertProfile(user, { displayName: "Local Student" }),
        upsertProfile(user, { timezone: "UTC" }),
        upsertStudentProfile(user, { district: "Warwick" }),
        upsertStudentProfile(user, { interests: ["Technology"] }),
      ]);
      expect(await getProfileByUserId(user)).toMatchObject({
        displayName: "Local Student",
        timezone: "UTC",
      });
      expect(await getStudentProfileByUserId(user)).toMatchObject({
        district: "Warwick",
        interests: ["Technology"],
      });
    });

    it("keeps the first submission and every stage event under contention", async () => {
      const sql = (await getSql())!;
      const stages = [
        "submitted",
        "interview",
        "under_review",
        "offer",
      ] as const;
      const [submitted] = await Promise.all(
        stages.map(stage => updateApplicationStage(user, application, stage))
      );
      expect(submitted.submittedAt).toBeInstanceOf(Date);
      const [final] =
        await sql`SELECT is_submitted,submitted_at FROM student_applications WHERE id=${application}`;
      expect(final.is_submitted).toBe(true);
      expect(new Date(final.submitted_at)).toEqual(submitted.submittedAt);
      const events =
        await sql`SELECT stage FROM application_events WHERE application_id=${application}`;
      expect(events.map(row => row.stage).sort()).toEqual([...stages].sort());
    });
  }
);
