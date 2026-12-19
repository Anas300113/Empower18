import { Toaster } from "@/components/ui/sonner";
import NotFound from "@/pages/NotFound";
import Onboarding from "@/pages/Onboarding";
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

const ListingSubmission = lazy(() => import("@/pages/ListingSubmission"));
const AdminIntake = lazy(() => import("@/pages/AdminIntake"));
const Admin = lazy(() =>
  import("@/pages/Admin").then(module => ({ default: module.Admin }))
);
const RuntimeDiagnostics = lazy(() =>
  import("@/pages/RuntimeDiagnostics").then(module => ({
    default: module.RuntimeDiagnostics,
  }))
);

function PageFallback() {
  return <main className="container-wide platform-main">Loading page…</main>;
}

function loginPath() {
  const requested = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  return `/login?next=${encodeURIComponent(safeInternalPath(requested, "/app"))}`;
}

function StudentGate({ children }: { children: React.ReactNode }) {
  const { loading, isAuthenticated, profileLoading, profileError } = useAuth();
  if (loading || profileLoading)
    return (
      <main className="container-wide platform-main">
        Loading your account…
      </main>
    );
  if (!isAuthenticated) return <Redirect to={loginPath()} />;
  if (profileError)
    return (
      <main className="container-wide platform-main">
        <h1>We could not load your profile</h1>
        <p>
          Please refresh and try again. If this continues, contact the programme
          team.
        </p>
      </main>
    );
  return <>{children}</>;
}

function AdminGate({ children }: { children: React.ReactNode }) {
  const { loading, isAuthenticated, profileLoading, roles } = useAuth();
  if (loading || profileLoading)
    return (
      <main className="container-wide platform-main">Checking access…</main>
    );
  if (!isAuthenticated) return <Redirect to={loginPath()} />;
  if (!roles.includes("admin")) return <Redirect to="/app" />;
  return <>{children}</>;
}

function Router() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Switch>
        {/* Canonical Empower18 UI/UX workspace. */}
        <Route path="/" component={Empower18} />
        <Route path="/start">
          <Redirect to="/register?next=%2Fonboarding" />
        </Route>
        <Route path="/signin" component={Empower18} />
        <Route path="/app" component={Empower18} />
        <Route path="/app/explore" component={Empower18} />
        <Route path="/app/opening/:id" component={Empower18} />
        <Route path="/app/guides" component={Empower18} />
        <Route path="/app/:rest*" component={Empower18} />

        {/* Auth utility routes remain separate because Supabase owns their lifecycle. */}
        <Route path="/login">
          <Redirect
            to={`/signin?next=${encodeURIComponent(safeInternalPath(new URLSearchParams(window.location.search).get("next"), "/app"))}`}
          />
        </Route>
        <Route path="/register" component={Register} />
        <Route path="/forgot-password" component={ForgotPassword} />
        <Route path="/reset-password" component={ResetPassword} />
        <Route path="/verify-email" component={VerifyEmail} />
        <Route path="/onboarding">
          <StudentGate>
            <Onboarding />
          </StudentGate>
        </Route>
        <Route path="/dashboard">
          <Redirect to="/app" />
        </Route>
        <Route path="/opportunities">
          <Redirect to="/app/explore" />
        </Route>
        <Route path="/opportunities/:id">
          {params => (
            <Redirect to={`/app/opening/${encodeURIComponent(params.id)}`} />
          )}
        </Route>
        <Route path="/careers">
          <Redirect to="/app/explore" />
        </Route>
        <Route path="/applications">
          <Redirect to="/app/tracker" />
        </Route>
        <Route path="/tools/cv">
          <Redirect to="/app/cv" />
        </Route>
        <Route path="/tools">
          <Redirect to="/app/cv" />
        </Route>
        <Route path="/notifications">
          <Redirect to="/app/alerts" />
        </Route>
        <Route path="/support">
          <Redirect to="/app/guides" />
        </Route>
        <Route path="/settings">
          <Redirect to="/app/profile" />
        </Route>
        <Route path="/admin">
          <AdminGate>
            <Admin />
          </AdminGate>
        </Route>
        <Route path="/submit-opportunity" component={ListingSubmission} />
        <Route path="/admin/intake">
          <AdminGate>
            <AdminIntake />
          </AdminGate>
        </Route>
        <Route path="/admin/diagnostics">
          <AdminGate>
            <RuntimeDiagnostics />
          </AdminGate>
        </Route>
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <Toaster />
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <Router />
      </ThemeProvider>
    </ErrorBoundary>
  );
}
