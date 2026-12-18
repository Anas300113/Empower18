import { getSql } from "./index";
import type { trackerItemDates } from "../../drizzle/schema";

type TrackerDate = typeof trackerItemDates.$inferSelect;
type Entry = Omit<TrackerDate, "id" | "updatedAt">;
export type CalendarDate = Omit<TrackerDate, "updatedAt"> & {
  title: string;
  utc: string | null;
  stamp: string;
};

async function connection() {
  const sql = await getSql();
  if (!sql) throw new Error("Database is not available");
  return sql;
}

export async function listTrackerDates(
  userId: string,
  scope: "all" | "upcoming"
) {
  const sql = await connection();
  // All-day dates remain upcoming throughout their UK calendar day.
  const upcoming = scope === "upcoming";
  return sql<CalendarDate[]>`
    SELECT d.id, d.application_id AS "applicationId", d.kind, d.label,
      d.day::text AS day, d.clock, o.title,
      to_char(d.updated_at AT TIME ZONE 'UTC', 'YYYYMMDD"T"HH24MISS"Z"') AS stamp,
      to_char(((d.day + d.clock::time) AT TIME ZONE 'Europe/London') AT TIME ZONE 'UTC',
              'YYYYMMDD"T"HH24MISS"Z"') AS utc
    FROM tracker_item_dates d
    JOIN student_applications a ON a.id = d.application_id
    JOIN opportunities o ON o.id = a.opportunity_id
    WHERE a.user_id = ${userId}
      ${
        upcoming
          ? sql`AND CASE WHEN d.clock IS NULL
        THEN d.day >= (now() AT TIME ZONE 'Europe/London')::date
        ELSE (d.day + d.clock::time) AT TIME ZONE 'Europe/London' >= date_trunc('minute', now()) END`
          : sql``
      }
    ORDER BY d.day, d.clock NULLS FIRST, d.id
    ${upcoming ? sql`LIMIT 5` : sql``}`;
}

export async function saveTrackerDate(
  userId: string,
  input: Entry & { id?: string }
) {
  const sql = await connection();
  const { id, applicationId, kind, label, day, clock } = input;
  const rows = id
    ? await sql`UPDATE tracker_item_dates d
          SET kind=${kind}, label=${label}, day=${day}, clock=${clock}, updated_at=now()
          FROM student_applications a
          WHERE d.id=${id} AND d.application_id=a.id AND a.id=${applicationId}
            AND a.user_id=${userId} RETURNING d.id`
    : await sql`INSERT INTO tracker_item_dates(application_id, kind, label, day, clock)
          SELECT id, ${kind}, ${label}, ${day}::date, ${clock} FROM student_applications
          WHERE id=${applicationId} AND user_id=${userId} RETURNING id`;
  if (!rows.length) throw new Error("Application not found");
}

export async function deleteTrackerDate(userId: string, id: string) {
  const sql = await connection();
  const rows =
    await sql`DELETE FROM tracker_item_dates d USING student_applications a
    WHERE d.id=${id} AND d.application_id=a.id AND a.user_id=${userId} RETURNING d.id`;
  if (!rows.length) throw new Error("Application not found");
}
