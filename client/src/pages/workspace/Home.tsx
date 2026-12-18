import { ArrowRight, Bookmark, UserRound } from "lucide-react";
import { useMemo, useState } from "react";
import { isDeadlineUrgent } from "@shared/deadlines";
import { UpcomingDates } from "./components/UpcomingDates";
import { EmptyState } from "@/pages/workspace/components/controls";
import {
  type Opening,
  type OpportunityApiItem,
  formatOpportunityDate,
  toOpening,
} from "@/pages/workspace/opportunity";

function OpeningCard({
  opening,
  onOpen,
  saved,
  onSave,
}: {
  opening: Opening;
  onOpen: () => void;
  saved: boolean;
  onSave: () => void;
}) {
  const color =
    opening.category === "Internship"
      ? "peach"
      : opening.category === "University"
        ? "lilac"
        : opening.category === "Job"
          ? "mint"
          : opening.category === "Graduate"
            ? "lilac"
            : "pink";
  const urgent = isDeadlineUrgent(opening.deadlineAt);
  return (
    <article className={`opening-card pastel-${color}`}>
      <div className="opening-card-top">
        <span className="category-label">{opening.category}</span>
        <span className={`status-tag ${urgent ? "urgent" : ""}`}>
          {opening.closing}
        </span>
      </div>
      <button className="opening-title-button" onClick={onOpen}>
        <h3>{opening.title}</h3>
      </button>
      <p className="opening-employer">
        {opening.employer} · {opening.location}
      </p>
      <p className="opening-source-meta">
        {opening.sourceName || "Source not recorded"} · Checked{" "}
        {formatOpportunityDate(opening.sourceLastChecked, "date unavailable")} ·
        Verified {formatOpportunityDate(opening.verifiedAt, "date unavailable")}
      </p>
      <div className="opening-card-bottom">
        <span>{opening.detail}</span>
        <button
          className={`save-button ${saved ? "saved" : ""}`}
          aria-pressed={saved}
          aria-label={`${saved ? "Remove" : "Save"} ${opening.title}`}
          onClick={onSave}
        >
          <Bookmark size={19} fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
    </article>
  );
}

export default function HomeScreen({
  navigate,
  savedIds,
  toggleSave,
  displayName,
  opportunities,
  loading,
  failed,
  hasPreferences,
  catalogueEmpty,
  catalogueKnown,
  onRetry,
}: {
  navigate: (path: string) => void;
  savedIds: string[];
  toggleSave: (id: string) => void;
  displayName: string;
  opportunities: OpportunityApiItem[];
  loading: boolean;
  failed: boolean;
  hasPreferences: boolean;
  catalogueEmpty: boolean;
  catalogueKnown: boolean;
  onRetry: () => void;
}) {
  const [filter, setFilter] = useState("All");
  const filters = [
    "All",
    "Apprenticeships",
    "University",
    "Internships",
    "Jobs",
  ];
  const matched = useMemo(
    () =>
      opportunities
        .map(toOpening)
        .filter(
          item =>
            filter === "All" ||
            item.category
              .toLowerCase()
              .startsWith(filter.replace(/s$/, "").toLowerCase())
        ),
    [filter, opportunities]
  );
  const firstName = displayName.trim().split(/\s+/)[0] || "there";
  return (
    <>
      <div className="home-greeting">
        <div>
          <h1>Welcome, {firstName}.</h1>
          <p>Here are live opportunities to help you take your next step.</p>
        </div>
        <button
          className="avatar avatar-mobile"
          onClick={() => navigate("/app/profile")}
          aria-label="Open profile"
        >
          <UserRound size={20} />
        </button>
      </div>
      <UpcomingDates navigate={navigate} />
      <div
        className="filter-row"
        role="group"
        aria-label="Filter openings by pathway"
      >
        {filters.map(item => (
          <button
            role="button"
            aria-pressed={filter === item}
            className={`filter-chip ${filter === item ? "is-selected" : ""}`}
            key={item}
            onClick={() => setFilter(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="section-header">
        <div>
          <h2>Opportunities for you</h2>
          <p>Published listings from verified sources.</p>
        </div>
        <button
          className="text-button"
          onClick={() => navigate("/app/explore")}
        >
          See all <ArrowRight size={15} />
        </button>
      </div>
      <div className="matched-grid">
        {loading ? (
          <div className="empty-state" role="status" aria-busy="true">
            <h3>Finding live matches…</h3>
            <p>
              Checking currently published opportunities for your selected
              routes.
            </p>
          </div>
        ) : failed ? (
          <EmptyState
            title="We could not load your live matches"
            text="Your saved preferences are unchanged. Try again or browse all published opportunities."
            action="Try again"
            onAction={onRetry}
          />
        ) : matched.length ? (
          matched.map(item => (
            <OpeningCard
              key={item.id}
              opening={item}
              onOpen={() => navigate(`/app/opening/${item.id}`)}
              saved={savedIds.includes(item.id)}
              onSave={() => toggleSave(item.id)}
            />
          ))
        ) : (
          <EmptyState
            title={
              opportunities.length
                ? "No openings match this filter"
                : catalogueKnown && catalogueEmpty
                  ? "No live opportunities are available yet"
                  : hasPreferences
                    ? "No live matches for your selected routes"
                    : "No route preferences saved yet"
            }
            text={
              opportunities.length
                ? "Try another pathway or browse all openings."
                : catalogueKnown && catalogueEmpty
                  ? "The verified catalogue is currently empty. Update your profile, prepare your CV or personal statement, or save a goal while you wait."
                  : hasPreferences
                    ? "There are no live matches for your selected routes. You can still explore all published opportunities."
                    : "Choose routes in onboarding to personalize matches, or explore every published opportunity now."
            }
            action={
              opportunities.length || hasPreferences || catalogueEmpty
                ? "Explore opportunities"
                : "Choose routes"
            }
            onAction={() =>
              navigate(
                opportunities.length || hasPreferences || catalogueEmpty
                  ? "/app/explore"
                  : "/onboarding"
              )
            }
          />
        )}
        {!loading &&
          !failed &&
          !matched.length &&
          !opportunities.length &&
          catalogueKnown &&
          catalogueEmpty && (
            <nav
              className="empty-state-links"
              aria-label="Prepare while you wait"
            >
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
                Prepare CV or personal statement
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => navigate("/app/goals")}
              >
                Review saved goals
              </button>
            </nav>
          )}
      </div>
    </>
  );
}
