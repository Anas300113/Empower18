import { Bell } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { getUpcomingDeadlines } from "@shared/upcoming-deadlines";
import { UpcomingDates } from "./components/UpcomingDates";
import { toast } from "sonner";
import { EmptyState } from "@/pages/workspace/components/controls";
import { formatOpportunityDate } from "@/pages/workspace/opportunity";

export default function AlertsScreen({
  navigate,
}: {
  navigate: (path: string) => void;
}) {
  const catalogue = trpc.opportunities.summary.useQuery();
  const notifications = trpc.notifications.list.useQuery();
  const preferences = trpc.notifications.preferences.useQuery();
  const applications = trpc.applications.list.useQuery();
  const utils = trpc.useUtils();
  const update = trpc.notifications.updatePreferences.useMutation({
    onSuccess: () => {
      utils.notifications.preferences.invalidate();
      toast.success("Alert settings saved.");
    },
    onError: error => toast.error(error.message),
  });
  const prefs = preferences.data;
  const upcoming = getUpcomingDeadlines(
    (applications.data ?? []).map(item => ({
      id: item.opportunity.id,
      title: item.opportunity.title,
      deadline: item.opportunity.applicationDeadlineAt,
    }))
  );
  return (
    <>
      <div className="page-heading">
        <h1>Alerts</h1>
        <p>Choose how Empower18 keeps you up to date.</p>
      </div>
      <UpcomingDates navigate={navigate} />
      <div className="alerts-layout">
        <section
          className="alerts-list"
          aria-labelledby="live-opportunities-alert-title"
        >
          <h2 id="live-opportunities-alert-title">Live opportunities</h2>
          {catalogue.isLoading ? (
            <p role="status" aria-busy="true">
              Checking the verified live catalogue…
            </p>
          ) : catalogue.isError ? (
            <div role="alert">
              We could not check whether verified live opportunities are
              available. Try again, or open Explore.{" "}
              <button type="button" onClick={() => void catalogue.refetch()}>
                Retry
              </button>
            </div>
          ) : (catalogue.data?.total ?? 0) === 0 ? (
            <>
              <p>
                No verified live opportunities are available right now. Listings
                appear only after their sources are checked and opportunities
                are verified. When a listing is available, its source,
                last-checked date, verification date, and original link are
                shown on the listing.
              </p>
              <nav
                className="empty-state-links"
                aria-label="Prepare while no live opportunities are available"
              >
                <button
                  type="button"
                  className="text-button"
                  onClick={() => navigate("/app/explore")}
                >
                  Explore catalogue
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => navigate("/app/profile")}
                >
                  Update profile
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => navigate("/app/cv")}
                >
                  Prepare CV
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => navigate("/app/goals")}
                >
                  Review saved goals
                </button>
              </nav>
            </>
          ) : (
            <p>
              {catalogue.data?.total ?? 0} verified live{" "}
              {(catalogue.data?.total ?? 0) === 1
                ? "opportunity is"
                : "opportunities are"}{" "}
              available. Each listing shows its source, freshness, verification
              status, and original link.
            </p>
          )}
        </section>
        <section className="alerts-list">
          <h2>Upcoming tracker deadlines</h2>
          {preferences.isLoading ? (
            <p role="status" aria-busy="true">
              Checking your saved reminder settings…
            </p>
          ) : preferences.isError ? (
            <div role="alert">
              We could not load your reminder settings.{" "}
              <button type="button" onClick={() => void preferences.refetch()}>
                Retry
              </button>
            </div>
          ) : !prefs?.inAppEnabled || !prefs?.deadlineReminders ? (
            <p>In-app deadline reminders are turned off in your settings.</p>
          ) : applications.isLoading ? (
            <p role="status" aria-busy="true">
              Loading your tracked deadlines…
            </p>
          ) : applications.isError ? (
            <div role="alert">
              We could not load tracked deadlines. Try again.{" "}
              <button type="button" onClick={() => void applications.refetch()}>
                Retry
              </button>
            </div>
          ) : upcoming.length ? (
            upcoming.map(item => (
              <article className="alert-row" key={`deadline-${item.id}`}>
                <div className="alert-icon">
                  <Bell size={17} />
                </div>
                <div>
                  <strong>{item.title}</strong>
                  <span>
                    Application closes {formatOpportunityDate(item.deadline!)}
                  </span>
                </div>
                <button
                  className="countdown-tag"
                  type="button"
                  onClick={() =>
                    window.location.assign(`/app/opening/${item.id}`)
                  }
                >
                  View
                </button>
              </article>
            ))
          ) : (
            <EmptyState
              title="No upcoming tracker deadlines"
              text="Deadlines come from opportunities you have added to your tracker. Explore verified listings or review your tracker to get started."
              action="Explore opportunities"
              onAction={() => navigate("/app/explore")}
            />
          )}
          <p className="data-note">
            These reminders are calculated from your saved tracker and do not
            send email or push messages.
          </p>
        </section>
        <section className="alerts-list">
          <h2>Recent notifications</h2>
          {notifications.isLoading ? (
            <p role="status" aria-busy="true">
              Loading notifications…
            </p>
          ) : notifications.isError ? (
            <div role="alert">
              We could not load your notifications.{" "}
              <button
                type="button"
                onClick={() => void notifications.refetch()}
              >
                Retry
              </button>
            </div>
          ) : (
            !notifications.data?.length && (
              <EmptyState
                title="No recent notifications"
                text="There are no new account alerts right now. Your upcoming deadlines are calculated from saved tracker entries."
                action="Open tracker"
                onAction={() => navigate("/app/tracker")}
              />
            )
          )}
          {!notifications.isLoading &&
            !notifications.isError &&
            notifications.data?.map(item => (
              <article className="alert-row" key={item.id}>
                <div className="alert-icon">
                  <Bell size={17} />
                </div>
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.content}</span>
                </div>
                <span className="countdown-tag">
                  {item.isRead ? "Read" : "New"}
                </span>
              </article>
            ))}
        </section>
        <section className="alert-settings">
          <h2>Your settings</h2>
          {preferences.isLoading && (
            <p role="status" aria-busy="true">
              Loading alert settings…
            </p>
          )}
          {preferences.isError && (
            <div role="alert">
              We could not load alert settings.{" "}
              <button type="button" onClick={() => void preferences.refetch()}>
                Retry
              </button>
            </div>
          )}
          <label className="setting-row setting-row-disabled">
            <span>
              Email updates <small>Unavailable pending approval</small>
            </span>
            <input
              type="checkbox"
              checked={false}
              disabled
              aria-label="Email updates unavailable"
              readOnly
            />
          </label>
          {!preferences.isLoading && !preferences.isError && (
            <label className="setting-row">
              <span>
                Email me when opportunities go live{" "}
                <small>
                  Optional interest only. Email delivery is disabled and this
                  preference does not enable delivery.
                </small>
              </span>
              <input
                type="checkbox"
                checked={Boolean(prefs?.opportunityGoLiveOptIn)}
                disabled={update.isPending}
                onChange={event =>
                  update.mutate({
                    opportunityGoLiveOptIn: event.target.checked,
                  })
                }
                aria-label="Email me when opportunities go live (delivery disabled)"
              />
            </label>
          )}
          <Setting
            checked={Boolean(prefs?.inAppEnabled)}
            label="Programme reminders"
            onChange={value => update.mutate({ inAppEnabled: value })}
          />
          <Setting
            checked={Boolean(prefs?.deadlineReminders)}
            label="Deadline reminders"
            onChange={value => update.mutate({ deadlineReminders: value })}
          />
          <Setting
            checked={Boolean(prefs?.newOpportunities)}
            label="New opportunity matches"
            onChange={value => update.mutate({ newOpportunities: value })}
          />
        </section>
      </div>
    </>
  );
}

function Setting({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="setting-row">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={e => onChange(e.target.checked)}
      />
    </label>
  );
}
