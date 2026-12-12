import { describe, expect, it } from "vitest";
import { getUpcomingDeadlines } from "./upcoming-deadlines";

describe("getUpcomingDeadlines", () => {
  it("returns only dated records within the horizon in chronological order", () => {
    const now = new Date("2026-12-01T00:00:00Z");
    const records = [
      { id: "late", title: "Later", deadline: "2026-12-20T00:00:00Z" },
      { id: "none", title: "No date", deadline: null },
      { id: "past", title: "Past", deadline: "2026-11-30T00:00:00Z" },
      { id: "early", title: "Soon", deadline: "2026-12-02T00:00:00Z" },
      { id: "far", title: "Far", deadline: "2027-02-01T00:00:00Z" },
    ];
    expect(getUpcomingDeadlines(records, now, 30).map(item => item.id)).toEqual(["early", "late"]);
  });

  it("ignores invalid deadlines", () => {
    expect(getUpcomingDeadlines([{ id: "bad", title: "Bad", deadline: "not-a-date" }], new Date("2026-12-01T00:00:00Z"))).toEqual([]);
  });
});
