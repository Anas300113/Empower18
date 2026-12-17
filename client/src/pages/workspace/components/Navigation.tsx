import {
  ArrowRight,
  BriefcaseBusiness,
  ClipboardList,
  Compass,
  HeartHandshake,
  Home as HomeIcon,
  Settings2,
  Target,
  UserRound,
} from "lucide-react";
import { BearMark, Button } from "@/pages/workspace/components/controls";

const routeNames: {
  key: string;
  label: string;
  icon: typeof HomeIcon;
  count?: string;
}[] = [
  { key: "home", label: "Home", icon: HomeIcon },
  { key: "explore", label: "Explore", icon: Compass },
  { key: "tracker", label: "Tracker", icon: ClipboardList },
  { key: "goals", label: "Goals", icon: Target },
  { key: "cv", label: "Build", icon: BriefcaseBusiness },
  { key: "mentors", label: "Connect", icon: HeartHandshake },
];

export function Sidebar({
  active,
  navigate,
}: {
  active: string;
  navigate: (path: string) => void;
}) {
  return (
    <aside className="sidebar">
      <a className="sidebar-logo" href="/" aria-label="Empower18">
        <BearMark small />
      </a>
      <nav className="sidebar-nav" aria-label="Student navigation">
        {routeNames.map(({ key, label, icon: Icon, count }) => (
          <button
            key={key}
            className={`side-link ${active === key ? "active" : ""}`}
            aria-current={active === key ? "page" : undefined}
            onClick={() => navigate(`/app/${key}`)}
          >
            <span className="side-icon">
              <Icon size={21} strokeWidth={1.8} />
              {count && (
                <span
                  className={`nav-badge ${key === "explore" || key === "tracker" ? "badge-lilac" : "badge-orange"}`}
                >
                  {count}
                </span>
              )}
            </span>
            <span className="side-label">{label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <button
          className="avatar avatar-nav"
          onClick={() => navigate("/app/profile")}
          aria-label="Open profile"
        >
          <UserRound size={18} />
        </button>
      </div>
    </aside>
  );
}

export function MobileTabs({
  active,
  navigate,
}: {
  active: string;
  navigate: (path: string) => void;
}) {
  return (
    <nav className="mobile-tabs" aria-label="Main tabs">
      {routeNames.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          className={`mobile-tab ${active === key ? "active" : ""}`}
          aria-current={active === key ? "page" : undefined}
          onClick={() => navigate(`/app/${key}`)}
        >
          <span>
            <Icon size={20} />
          </span>
          <small>{label}</small>
        </button>
      ))}
    </nav>
  );
}

export function RightPanel({
  savedCount,
  trackedCount,
  progressLoading,
  progressFailed,
  onRetry,
  navigate,
  displayName,
}: {
  savedCount: number;
  trackedCount: number;
  progressLoading: boolean;
  progressFailed: boolean;
  onRetry: () => void;
  navigate: (path: string) => void;
  displayName: string;
}) {
  const firstName = displayName.trim().split(/\s+/)[0] || "there";
  return (
    <aside className="right-panel">
      <div className="student-identity">
        <div className="avatar avatar-panel">
          {firstName.slice(0, 1).toUpperCase()}
        </div>
        <div>
          <strong>{displayName || "Your profile"}</strong>
          <span>Private student profile</span>
        </div>
        <button
          className="icon-button"
          onClick={() => navigate("/app/profile")}
          aria-label="Open profile settings"
        >
          <Settings2 size={18} />
        </button>
      </div>
      <section className="route-progress-card">
        <div className="route-progress-head">
          <div>
            <span className="next-label">Your workspace</span>
            <h3>
              {savedCount && trackedCount
                ? "Your next steps are underway"
                : "Build your next-step plan"}
            </h3>
          </div>
        </div>
        {progressLoading ? (
          <p className="field-hint" role="status" aria-busy="true">
            Checking your saved and tracked records…
          </p>
        ) : progressFailed ? (
          <div className="field-hint" role="alert">
            We could not check your saved and tracked records.{" "}
            <button className="text-button" type="button" onClick={onRetry}>
              Try again
            </button>
          </div>
        ) : (
          <p className="field-hint">
            {savedCount} saved opportunit{savedCount === 1 ? "y" : "ies"} ·{" "}
            {trackedCount} tracked application{trackedCount === 1 ? "" : "s"}
          </p>
        )}
        {!progressLoading && !progressFailed && (
          <ul className="progress-checklist" aria-label="Next-step progress">
            <li>
              {savedCount > 0 ? "Complete" : "Next"}: save a published
              opportunity
            </li>
            <li>
              {trackedCount > 0 ? "Complete" : "Next"}: add an application to
              your tracker
            </li>
          </ul>
        )}
        <Button
          className="panel-cta"
          onClick={() =>
            navigate(trackedCount ? "/app/tracker" : "/app/explore")
          }
        >
          {trackedCount ? "Open tracker" : "Browse openings"}{" "}
          <ArrowRight size={15} />
        </Button>
      </section>
    </aside>
  );
}
