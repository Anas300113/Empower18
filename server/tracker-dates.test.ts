import { expect, it } from "vitest";
import { calendarFile, calendarResponse } from "./_core/calendar";
import { trackerDateInput } from "./routers/applications";

const date = {
  id: "a960c56e-a13c-46ed-8483-0f75562304ad",
  applicationId: "986d4202-63bc-4391-a234-3e3adbaad1d3",
  kind: "custom",
  label: "Open day",
  day: "2030-02-01",
  clock: null,
  utc: null,
  updatedAt: new Date("2029-10-02T18:20:27Z"),
  title: "Arts",
} as const;

it.each([
  { day: "2030-02-29" },
  { clock: "25:00" },
  { kind: "deadline" },
  { label: null },
  { label: " " },
  { label: "x".repeat(81) },
  { label: "x\nATTENDEE:bad" },
])("rejects invalid event input %j", change => {
  expect(trackerDateInput.safeParse({ ...date, ...change }).success).toBe(
    false
  );
});

it("uses stable private, all-day events with no notes or account fields", () => {
  const event = { ...date, notes: "Private diary" };
  const file = calendarFile([event]);
  expect(file).toContain("UID:" + date.id + "@empower18\r\n");
  expect(file).toContain(
    "DTSTAMP:20291002T182027Z\r\nDTSTART;VALUE=DATE:20300201"
  );
  expect(file).not.toContain(date.applicationId);
  expect(file).not.toContain(event.notes);
  expect(file.endsWith("END:VCALENDAR\r\n")).toBe(true);
});

it("escapes text and folds UTF-8 without splitting characters or injecting fields", () => {
  const title = "🎨".repeat(55) + ",;\\\r\nATTENDEE:bad";
  const file = calendarFile([{ ...date, title }]);
  for (const line of file.split("\r\n"))
    expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  const unfolded = file.replaceAll("\r\n ", "");
  expect(unfolded).toContain("🎨".repeat(55) + "\\,\\;\\\\\\nATTENDEE:bad");
  expect(file).not.toContain("\r\nATTENDEE:");
});

it("rejects unauthenticated calendar requests without allowing caching", async () => {
  const response = await calendarResponse(undefined);
  expect(response.status).toBe(401);
  expect(response.headers.get("cache-control")).toContain("no-store");
});
