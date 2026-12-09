import { Toaster } from "@/components/ui/sonner";
import NotFound from "@/pages/NotFound";
import Home from "@/pages/Home";
import Onboarding from "@/pages/Onboarding";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";
import VerifyEmail from "@/pages/VerifyEmail";
import { lazy, Suspense } from "react";
import { Route, Switch } from "wouter";
import { Redirect } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useAuth } from "./_core/hooks/useAuth";
import { safeInternalPath } from "@shared/redirects";
import Empower18 from "./pages/Empower18";

const Admin = lazy(() => import("@/pages/Platform").then(module => ({ default: module.Admin })));
const Applications = lazy(() => import("@/pages/Platform").then(module => ({ default: module.Applications })));
const Careers = lazy(() => import("@/pages/Platform").then(module => ({ default: module.Careers })));
const CvBuilder = lazy(() => import("@/pages/CvBuilder"));
const Dashboard = lazy(() => import("@/pages/Platform").then(module => ({ default: module.Dashboard })));
const Explore = lazy(() => import("@/pages/Platform").then(module => ({ default: module.Explore })));
const NotificationsPage = lazy(() => import("@/pages/Platform").then(module => ({ default: module.NotificationsPage })));
const OpportunityDetail = lazy(() => import("@/pages/Platform").then(module => ({ default: module.OpportunityDetail })));
const Settings = lazy(() => import("@/pages/Platform").then(module => ({ default: module.Settings })));
const Support = lazy(() => import("@/pages/Platform").then(module => ({ default: module.Support })));
const Tools = lazy(() => import("@/pages/Platform").then(module => ({ default: module.Tools })));

function PageFallback() {
  return <main className="container-wide platform-main">Loading page…</main>;
}

function loginPath() {
  const requested = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  return `/login?next=${encodeURIComponent(safeInternalPath(requested, "/app"))}`;
}

function StudentGate({ children }: { children: React.ReactNode }) {
  const { loading, isAuthenticated, profileLoading, profileError } = useAuth();
  if (loading || profileLoading) return <main className="container-wide platform-main">Loading your account…</main>;
  if (!isAuthenticated) return <Redirect to={loginPath()} />;
  if (profileError) return <main className="container-wide platform-main"><h1>We could not load your profile</h1><p>Please refresh and try again. If this continues, contact the programme team.</p></main>;
  return <>{children}</>;
}

function AdminGate({ children }: { children: React.ReactNode }) {
  const { loading, isAuthenticated, profileLoading, roles } = useAuth();
  if (loading || profileLoading) return <main className="container-wide platform-main">Checking access…</main>;
  if (!isAuthenticated) return <Redirect to={loginPath()} />;
  if (!roles.includes("admin")) return <Redirect to="/dashboard" />;
  return <>{children}</>;
}

function Router() {
  return <Suspense fallback={<PageFallback />}><Switch>
    {/* Canonical Empower18 UI/UX workspace. */}
    <Route path="/" component={Empower18} />
    <Route path="/start"><Redirect to="/register?next=%2Fonboarding" /></Route>
    <Route path="/signin" component={Empower18} />
    <Route path="/app/explore" component={Empower18} />
    <Route path="/app/opening/:id" component={Empower18} />
    <Route path="/app/guides" component={Empower18} />
    <Route path="/app/:rest*"><StudentGate><Empower18 /></StudentGate></Route>

    {/* Production backend-backed routes retained for real functionality and permissions. */}
    <Route path="/login"><Redirect to={`/signin?next=${encodeURIComponent(safeInternalPath(new URLSearchParams(window.location.search).get("next"), "/app"))}`} /></Route>
    <Route path="/register" component={Register} />
    <Route path="/forgot-password" component={ForgotPassword} />
    <Route path="/reset-password" component={ResetPassword} />
    <Route path="/verify-email" component={VerifyEmail} />
    <Route path="/onboarding"><StudentGate><Onboarding /></StudentGate></Route>
    <Route path="/dashboard"><StudentGate><Dashboard /></StudentGate></Route>
    <Route path="/opportunities" component={Explore} />
    <Route path="/opportunities/:id">{params => <OpportunityDetail id={params.id} />}</Route>
    <Route path="/careers"><StudentGate><Careers /></StudentGate></Route>
    <Route path="/applications"><StudentGate><Applications /></StudentGate></Route>
    <Route path="/tools/cv"><StudentGate><CvBuilder /></StudentGate></Route>
    <Route path="/tools"><StudentGate><Tools /></StudentGate></Route>
    <Route path="/notifications"><StudentGate><NotificationsPage /></StudentGate></Route>
    <Route path="/support" component={Support} />
    <Route path="/settings"><StudentGate><Settings /></StudentGate></Route>
    <Route path="/admin"><AdminGate><Admin /></AdminGate></Route>
    <Route path="/404" component={NotFound} />
    <Route component={NotFound} />
  </Switch></Suspense>;
}

export default function App() {
  return <ErrorBoundary><ThemeProvider defaultTheme="light"><Toaster /><a className="skip-link" href="#main-content">Skip to main content</a><Router /></ThemeProvider></ErrorBoundary>;
}
