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
import { createDraft, deleteDraft, listDrafts, saveDraft } from "../db/ucas";
import { deleteTrackerDate, listTrackerDates, saveTrackerDate } from "../db/tracker-dates";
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

    it("scopes calendar reads and all date mutations to the parent owner", async () => {
      const other = randomUUID();
      const input = { applicationId: application, kind: "interview", label: null, day: "2099-07-12", clock: "10:30" } as const;
      await expect(saveTrackerDate(other, input)).rejects.toThrow("Application not found");
      await saveTrackerDate(user, input);
      const [date] = await listTrackerDates(user, "all");
      expect(date.utc).toBe("20990712T093000Z");
      expect(await listTrackerDates(other, "all")).toEqual([]);
      await expect(saveTrackerDate(other, { ...input, id:date.id, clock:null })).rejects.toThrow("Application not found");
      await expect(deleteTrackerDate(other, date.id)).rejects.toThrow("Application not found");
      await saveTrackerDate(user, { ...input, id:date.id, day:"2099-01-12" });
      expect(await listTrackerDates(user, "all")).toMatchObject([{ id:date.id, utc:"20990112T103000Z" }]);
      await deleteTrackerDate(user, date.id);
      expect(await listTrackerDates(user, "all")).toEqual([]);
    });

    it("rejects skipped UK clock times and selects the next five in order", async () => {
      const input = { applicationId: application, kind: "deadline", label:null, day:"2030-03-31", clock:"01:30" } as const;
      await expect(saveTrackerDate(user, input)).rejects.toMatchObject({code:"23514"});
      for (const day of ["2001-01-01", "2099-02-03","2099-02-02","2099-02-01","2099-02-04","2099-02-05","2099-02-06"])
        await saveTrackerDate(user, {...input, day, clock:null});
      const rows = await listTrackerDates(user, "upcoming");
      expect(rows.map(row => row.day)).toEqual(["2099-02-01","2099-02-02","2099-02-03","2099-02-04","2099-02-05"]);
    });

    it("caps concurrent UCAS creation, rejects stale edits and isolates owners", async () => {
      const created = await Promise.all(Array.from({length: 5}, (_, i) =>
        createDraft(user, "Draft " + i)));
      expect(created.filter(Boolean)).toHaveLength(3);
      const drafts = await listDrafts(user);
      expect(drafts.map(row => row.slot)).toEqual([1, 2, 3]);
      const {id, revision} = drafts[0];
      const content = {title:"Physics", motivation:"First edit", studies:"", experience:""};
      const other = randomUUID();
      expect(await listDrafts(other)).toEqual([]);
      expect(await saveDraft(other,id,revision,content)).toBeNull();
      expect(await deleteDraft(other,id,revision)).toBeNull();
      const writes = await Promise.all(["One", "Two"].map(motivation =>
        saveDraft(user,id,revision,{...content,motivation})));
      expect(writes.filter(Boolean)).toHaveLength(1);
      expect(await deleteDraft(user,id,revision)).toBeNull();
      const [latest] = await listDrafts(user);
      expect(latest.motivation).toBe(writes.find(Boolean)?.motivation);
      expect(await deleteDraft(user,id,latest.revision)).toEqual({id});
      expect(await createDraft(user,"Replacement")).toMatchObject({slot:1,motivation:""});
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
