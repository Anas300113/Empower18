import { dateTitle } from "../../shared/tracker-dates";
import { listTrackerDates, type CalendarDate } from "../db/tracker-dates";
import { resolveUser } from "./context";

// RFC 5545 limits content lines to 75 octets, including continuation spaces.
function fold(line: string) {
  let width = 0;
  let output = "";
  for (const char of line) {
    const bytes = Buffer.byteLength(char);
    if (width + bytes > 75) {
      output += "\r\n ";
      width = 1;
    }
    output += char;
    width += bytes;
  }
  return output;
}

function escapeText(text: string) {
  return text
    .replace(/([\\;,])/g, "\\$1")
    .replace(/\r\n?|\n/g, "\\n")
    .replace(/[\p{Cc}]/gu, " ");
}

export function calendarFile(entries: CalendarDate[]) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Empower18//Tracker//EN",
  ];
  for (const item of entries) {
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + item.id + "@empower18",
      "DTSTAMP:" +
        item.updatedAt
          .toISOString()
          .replace(/[-:]/g, "")
          .replace(/\.\d{3}/, ""),
      item.utc
        ? "DTSTART:" + item.utc
        : "DTSTART;VALUE=DATE:" + item.day.replaceAll("-", ""),
      "CLASS:PRIVATE",
      "SUMMARY:" + escapeText(dateTitle(item) + " — " + item.title),
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR", "");
  return lines.map(fold).join("\r\n");
}

export async function calendarResponse(authorization: string | undefined) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const user = await resolveUser({ headers: { authorization } });
  if (!user) return new Response("Sign in required", { status: 401, headers });
  if (!user.roles.includes("student"))
    return new Response("Student access required", { status: 403, headers });
  try {
    const dates = await listTrackerDates(user.id, "all");
    if (!dates.length) return new Response(null, { status: 204, headers });
    return new Response(calendarFile(dates), {
      headers: {
        ...headers,
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'attachment; filename="empower18-tracker.ics"',
      },
    });
  } catch (error) {
    console.error(
      "Calendar export failed",
      error instanceof Error ? error.name : "UnknownError"
    );
    return new Response("Calendar unavailable", { status: 503, headers });
  }
}
