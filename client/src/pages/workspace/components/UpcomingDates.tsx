import { trpc } from "@/lib/trpc";
import { dateTitle } from "@shared/tracker-dates";
import "./tracker-dates.css";

const ukDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function dateText(entry: { day: string; clock: string | null }) {
  const day = ukDay.format(new Date(entry.day + "T00:00:00Z"));
  return entry.clock ? day + " · " + entry.clock + " UK time" : day;
}

export function UpcomingDates({
  navigate,
}: {
  navigate: (path: string) => void;
}) {
  const dates = trpc.applications.dates.upcoming.useQuery(undefined, {
    refetchInterval: 60_000,
  });
  if (dates.isError)
    return (
      <p role="alert">
        Could not load your dates.{" "}
        <button type="button" onClick={() => void dates.refetch()}>
          Try again
        </button>
      </p>
    );
  if (!dates.data?.length) return null;
  return (
    <section
      className="upcoming-dates alerts-list"
      aria-label="Upcoming personal dates"
    >
      <h2>Upcoming personal dates</h2>
      <ol>
        {dates.data.map(entry => (
          <li key={entry.id}>
            <strong>
              {dateTitle(entry)} · {entry.title}
            </strong>
            <span>{dateText(entry)}</span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="filter-chip"
        onClick={() => navigate("/app/tracker")}
      >
        Manage dates in Tracker
      </button>
    </section>
  );
}
