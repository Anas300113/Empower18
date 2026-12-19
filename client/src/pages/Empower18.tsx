import { ArrowRight, Bell, Search, ShieldCheck, UserRound } from "lucide-react";
import {
  Suspense,
  lazy,
  useEffect,
  useRef,
  type ReactNode,
  useDeferredValue,
} from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { isKnownPage } from "@shared/pages";
import { applyWorkspaceMetadata } from "@/lib/routeMetadata";
import { BearMark, Button } from "@/pages/workspace/components/controls";
import { Welcome, SignInMock } from "@/pages/workspace/Landing";
import {
  Sidebar,
  MobileTabs,
  RightPanel,
} from "@/pages/workspace/components/Navigation";

const HomeScreen = lazy(() => import("./workspace/Home"));
const PathwaysScreen = lazy(() => import("./workspace/Explore"));
const TrackerScreen = lazy(() => import("./workspace/Tracker"));
const GoalsScreen = lazy(() => import("./workspace/Goals"));
const ProfileScreen = lazy(() => import("./workspace/Profile"));
const AlertsScreen = lazy(() => import("./workspace/Alerts"));
const OpeningDetail = lazy(() => import("./workspace/OpeningDetail"));
const GuidesScreen = lazy(() => import("./workspace/Guides"));
const MentorsScreen = lazy(() => import("./workspace/Mentors"));

const CvBuilderWorkspace = lazy(() => import("@/pages/CvBuilder"));
const UcasBuilder = lazy(() => import("@/pages/workspace/UcasBuilder"));

function CaseloadScreen() {
  return (
    <>
      <div className="page-heading">
        <h1>Caseload</h1>
        <p>Adviser records are protected by production permissions.</p>
      </div>
      <div className="empty-state">
        <span className="empty-icon">
          <ShieldCheck size={24} />
        </span>
        <h2>Adviser access required</h2>
        <p>
          This screen does not display invented students. Sign in with an
          authorised adviser account to use the production caseload tools.
        </p>
        <Button
          variant="secondary"
          onClick={() => window.location.assign("/signin")}
        >
          Sign in <ArrowRight size={16} />
        </Button>
      </div>
    </>
  );
}

function Dashboard({ section }: { section: string }) {
  const [, navigate] = useLocation();
  const { isAuthenticated } = useAuth();
  // A rejected private query triggers the global login redirect, even on public screens.
  const guestBrowsing =
    !isAuthenticated &&
    ["explore", "guides", "opening", "not-found"].includes(section);
  const profile = trpc.profile.me.useQuery();
  const notifications = trpc.notifications.list.useQuery(undefined, {
    enabled: !guestBrowsing,
  });
  const displayName = profile.data?.profile?.displayName || "";
  return (
    <>
      <div className="workspace-topline">
        <span className="mobile-brand">
          <BearMark small />
          <strong>Empower18</strong>
        </span>
        <span className="topline-spacer" />
        <button
          className="icon-button top-alert"
          onClick={() => navigate("/app/alerts")}
          aria-label="Open alerts"
        >
          <Bell size={19} />
          {!guestBrowsing && notifications.data?.some(item => !item.isRead) && (
            <span className="alert-dot" />
          )}
        </button>
        <button
          className="avatar avatar-top"
          onClick={() => navigate("/app/profile")}
          aria-label={`Open ${displayName || "profile"}`}
        >
          {displayName.slice(0, 1).toUpperCase() || <UserRound size={18} />}
        </button>
      </div>
      <WorkspacePage
        section={section}
        guestBrowsing={guestBrowsing}
        navigate={navigate}
        displayName={displayName}
      />
    </>
  );
}

function RouteContent({ children }: { children: ReactNode }) {
  // Begin a new screen in the background so a fast import avoids the minimum Suspense fallback delay.
  const ready = useDeferredValue(true, false);
  return import.meta.env.SSR || ready ? children : null;
}

function WorkspacePage({
  section,
  guestBrowsing,
  navigate,
  displayName,
}: {
  section: string;
  guestBrowsing: boolean;
  navigate: (path: string) => void;
  displayName: string;
}) {
  const [path] = useLocation();
  const opportunities = trpc.opportunities.matches.useQuery(undefined, {
    enabled: section === "home",
  });
  const catalogue = trpc.opportunities.summary.useQuery(undefined, {
    enabled: section === "home",
  });
  const saved = trpc.opportunities.savedList.useQuery(undefined, {
    enabled: !guestBrowsing,
  });
  const tracked = trpc.applications.list.useQuery(undefined, {
    enabled: section === "home",
  });
  const utils = trpc.useUtils();
  const save = trpc.opportunities.save.useMutation({
    onSuccess: () => utils.opportunities.savedList.invalidate(),
    onError: error => toast.error(error.message),
  });
  const unsave = trpc.opportunities.unsave.useMutation({
    onSuccess: () => utils.opportunities.savedList.invalidate(),
    onError: error => toast.error(error.message),
  });
  const savedIds = (saved.data || []).map(item => item.opportunityId);
  const toggleSave = (id: string) => {
    const current = savedIds.includes(id);
    (current ? unsave : save).mutate({ opportunityId: id });
  };
  let title = section === "ucas" ? "UCAS" : section.replace(/-/g, " ");
  title = title.charAt(0).toUpperCase() + title.slice(1);
  const header =
    section === "home" ? null : (
      <div className="workspace-screen-title">
        <span>{title}</span>
        <div className="screen-title-rule" />
      </div>
    );
  let content;
  if (section === "home")
    content = (
      <HomeScreen
        navigate={navigate}
        savedIds={savedIds}
        toggleSave={toggleSave}
        displayName={displayName}
        opportunities={opportunities.data?.items || []}
        loading={opportunities.isLoading || catalogue.isLoading}
        failed={opportunities.isError || catalogue.isError}
        hasPreferences={Boolean(opportunities.data?.hasPreferences)}
        catalogueEmpty={
          catalogue.isSuccess && (catalogue.data?.total ?? 0) === 0
        }
        catalogueKnown={catalogue.isSuccess}
        onRetry={() => {
          void opportunities.refetch();
          void catalogue.refetch();
        }}
      />
    );
  else if (section === "explore")
    content = <PathwaysScreen navigate={navigate} />;
  else if (section === "tracker")
    content = <TrackerScreen navigate={navigate} />;
  else if (section === "cv")
    content = (
      <>
        <button
          type="button"
          className="filter-chip"
          onClick={() => navigate("/app/ucas")}
        >
          UCAS personal statement
        </button>
        <CvBuilderWorkspace />
      </>
    );
  else if (section === "ucas") content = <UcasBuilder />;
  else if (section === "guides") content = <GuidesScreen navigate={navigate} />;
  else if (section === "mentors") content = <MentorsScreen />;
  else if (section === "goals") content = <GoalsScreen navigate={navigate} />;
  else if (section === "alerts") content = <AlertsScreen navigate={navigate} />;
  else if (section === "profile") content = <ProfileScreen />;
  else if (section === "caseload") content = <CaseloadScreen />;
  else content = <NotFoundWorkspace navigate={navigate} />;
  const detailMatch = path.match(/^\/app\/opening\/([^/]+)\/?$/);
  if (detailMatch)
    content = <OpeningDetail id={detailMatch[1]} navigate={navigate} />;
  return (
    <div className={`workspace-grid ${section === "home" ? "home-grid" : ""}`}>
      <main id="main-content" tabIndex={-1} className="main-content">
        {header}
        {section === "cv" ? (
          content
        ) : (
          <Suspense fallback={null}>
            <RouteContent key={section}>{content}</RouteContent>
          </Suspense>
        )}
      </main>
      {section === "home" && (
        <RightPanel
          savedCount={savedIds.length}
          trackedCount={tracked.data?.length ?? 0}
          progressLoading={saved.isLoading || tracked.isLoading}
          progressFailed={saved.isError || tracked.isError}
          onRetry={() => {
            void saved.refetch();
            void tracked.refetch();
          }}
          navigate={navigate}
          displayName={displayName}
        />
      )}
    </div>
  );
}

function NotFoundWorkspace({ navigate }: { navigate: (path: string) => void }) {
  return (
    <div className="empty-state">
      <Search size={28} />
      <h2>Page not found</h2>
      <p>That workspace page does not exist.</p>
      <Button onClick={() => navigate("/app")}>Back to home</Button>
    </div>
  );
}

export default function Empower18() {
  const [path, navigate] = useLocation();
  const previousPath = useRef(path);
  useEffect(() => {
    applyWorkspaceMetadata(path);
    if (previousPath.current !== path) {
      previousPath.current = path;
      window.requestAnimationFrame(() => {
        document
          .querySelector<HTMLElement>(".app-shell .main-content")
          ?.focus();
      });
    }
  }, [path]);
  if (path === "/")
    return (
      <>
        <Welcome />
      </>
    );
  if (path === "/signin")
    return (
      <>
        <SignInMock />
      </>
    );
  if (path === "/app/caseload")
    return (
      <div className="app-shell">
        <Sidebar active="" navigate={navigate} />
        <div className="app-main">
          <div className="workspace-topline">
            <span className="mobile-brand">
              <BearMark small />
              <strong>Empower18</strong>
            </span>
            <span className="topline-spacer" />
          </div>
          <main className="main-content standalone-content">
            <CaseloadScreen />
          </main>
        </div>
        <MobileTabs active="" navigate={navigate} />
      </div>
    );
  const parts = path.split("/").filter(Boolean);
  const section = isKnownPage(path.replace(/\/$/, ""))
    ? parts[1] || "home"
    : "not-found";
  const active = section === "ucas" ? "cv" : section;
  return (
    <div className="app-shell">
      <Sidebar active={active} navigate={navigate} />
      <div className="app-main">
        <Dashboard section={section} />
      </div>
      <MobileTabs active={active} navigate={navigate} />
    </div>
  );
}
