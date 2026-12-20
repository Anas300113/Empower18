import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { signIn } from "@/_core/auth";
import { trpc } from "@/lib/trpc";
import { useLocation } from "wouter";
import { formatDeadlineCountdown } from "@shared/deadlines";
import { authRedirectPath } from "@shared/redirects";
import { opportunityLocationLabel } from "@shared/location-label";
import { BearMark, Button } from "@/pages/workspace/components/controls";
import { formatOpportunityDate } from "@/pages/workspace/opportunity";

export function Welcome() {
  const [, navigate] = useLocation();
  const catalogue = trpc.opportunities.summary.useQuery(undefined, {
    staleTime: 60_000,
  });
  const routes = [
    {
      title: "Apprenticeships",
      description: "Training and paid work",
      color: "pink",
      letter: "A",
      filter: { route: "Apprenticeship" },
    },
    {
      title: "University",
      description: "Explore study routes",
      color: "lilac",
      letter: "U",
      filter: { route: "University" },
    },
    {
      title: "Internships",
      description: "Explore work experience",
      color: "peach",
      letter: "I",
      filter: { type: "internship" },
    },
    {
      title: "Jobs",
      description: "Explore opportunities across the UK",
      color: "mint",
      letter: "J",
      filter: { route: "Employment" },
    },
    {
      title: "Graduate roles",
      description: "Explore early-career roles",
      color: "pink",
      letter: "G",
      filter: { route: "Employment", q: "graduate" },
    },
  ];
  return (
    <main className="welcome-page">
      <header className="welcome-nav">
        <a className="brand-lockup" href="/" aria-label="Empower18 home">
          <BearMark />
          <span>Empower18</span>
        </a>
        <nav aria-label="Main navigation">
          <a href="/app/guides">Guides</a>
          <a href="/app/mentors">Mentors</a>
          <button className="nav-login" onClick={() => navigate("/signin")}>
            Sign in
          </button>
          <button
            className="nav-login"
            onClick={() => navigate("/app/explore")}
          >
            Browse opportunities
          </button>
        </nav>
      </header>
      <section className="welcome-hero">
        <div className="hero-copy">
          <div className="initiative-pill">
            <span className="initiative-dot" />
            Warwickshire Post-18 Skills Initiative
          </div>
          <h1>
            Find your next
            <br />
            <span>step after school.</span>
          </h1>
          <p>
            Explore opportunities across the UK and use your workspace to plan
            your next step after school.
          </p>
          <div className="hero-actions">
            <Button onClick={() => navigate("/start")}>
              Get started <ArrowRight size={18} />
            </Button>
            <Button
              variant="secondary"
              onClick={() => navigate("/app/explore")}
            >
              Browse pathways
            </Button>
          </div>
          <div className="proof-row">
            <div>
              <strong aria-live="polite">
                {catalogue.isLoading
                  ? "Checking"
                  : catalogue.isError
                    ? "Unavailable"
                    : (catalogue.data?.total ?? "Unavailable")}
              </strong>
              <span>verified opportunities currently available</span>
            </div>
          </div>
        </div>
        <div className="pathway-showcase">
          <div className="showcase-heading">
            <span>Browse opportunity types</span>
          </div>
          {routes.map(({ title, description, color, letter, filter }) => (
            <button
              key={title}
              className={`route-tile tile-${color}`}
              onClick={() =>
                navigate(
                  `/app/explore?${new URLSearchParams(Object.entries(filter)).toString()}`
                )
              }
            >
              <span className="route-letter">{letter}</span>
              <span>
                <strong>{title}</strong>
                <small>{description}</small>
              </span>
              <ArrowRight size={18} />
            </button>
          ))}
          <p className="sample-caption">
            Browse the live catalogue without signing in.
          </p>
        </div>
      </section>
      <section
        className="catalogue-preview"
        aria-labelledby="closing-soon-title"
      >
        <div className="catalogue-preview-heading">
          <div>
            <h2 id="closing-soon-title">Closing soon</h2>
            <p>Published opportunities from active, healthy sources.</p>
          </div>
          <Button variant="secondary" onClick={() => navigate("/app/explore")}>
            Browse all opportunities <ArrowRight size={16} />
          </Button>
        </div>
        {catalogue.isLoading && (
          <div
            className="catalogue-skeleton-grid"
            role="status"
            aria-label="Loading verified opportunities"
          >
            {[1, 2, 3].map(item => (
              <div
                className="catalogue-skeleton"
                key={item}
                aria-hidden="true"
              />
            ))}
          </div>
        )}
        {catalogue.isError && (
          <div className="catalogue-empty" role="alert">
            <strong>We could not check the opportunity catalogue.</strong>
            <span>Please try again, or browse the catalogue page.</span>
            <button className="text-button" onClick={() => catalogue.refetch()}>
              Try again
            </button>
          </div>
        )}
        {!catalogue.isLoading &&
          !catalogue.isError &&
          catalogue.data?.soonest.length === 0 && (
            <div className="catalogue-empty">
              <strong>
                No verified opportunities are currently available.
              </strong>
              <span>Check back later or browse published guides.</span>
              <a href="/app/guides">Browse guides</a>
            </div>
          )}
        {!catalogue.isLoading &&
          !catalogue.isError &&
          (catalogue.data?.soonest.length ?? 0) > 0 && (
            <div className="catalogue-preview-grid">
              {catalogue.data?.soonest.map(item => (
                <article className="catalogue-preview-card" key={item.id}>
                  <div className="catalogue-card-top">
                    <span className="category-label">
                      {item.organisationName || "Organisation not supplied"}
                    </span>
                    <span className="status-tag">
                      {formatDeadlineCountdown(item.applicationDeadlineAt)}
                    </span>
                  </div>
                  <h3>
                    <button onClick={() => navigate(`/app/opening/${item.id}`)}>
                      {item.title}
                    </button>
                  </h3>
                  <p className="catalogue-card-location">
                    {opportunityLocationLabel(item)}
                    {item.minAge != null &&
                      item.maxAge != null &&
                      ` · Ages ${item.minAge}–${item.maxAge}`}
                  </p>
                  <p className="catalogue-card-provenance">
                    Source: {item.sourceName || "Source name not supplied"}
                    <br />
                    Source checked:{" "}
                    {formatOpportunityDate(
                      item.sourceLastChecked,
                      "Not recorded"
                    )}
                    <br />
                    Verified:{" "}
                    {formatOpportunityDate(item.verifiedAt, "Not recorded")}
                  </p>
                  <div className="catalogue-card-links">
                    {item.sourceOfficialUrl && (
                      <a
                        href={item.sourceOfficialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Source details
                      </a>
                    )}
                    <a
                      href={
                        item.externalApplicationUrl ||
                        item.canonicalUrl ||
                        undefined
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-disabled={
                        !item.externalApplicationUrl && !item.canonicalUrl
                      }
                    >
                      Original listing
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
      </section>
      <footer className="welcome-footer">
        <span>Browse published opportunities without signing in.</span>
        <a href="/app/guides">Explore work experience guides</a>
        <a href="/submit-opportunity">Submit an opportunity</a>
      </footer>
    </main>
  );
}

export function SignInMock() {
  const [, navigate] = useLocation();
  const destination = authRedirectPath(window.location.search);
  const [feedback, setFeedback] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setFeedback("");
    const result = await signIn(email, password);
    setLoading(false);
    if (!result.ok) {
      setFeedback(result.error.message);
      return;
    }
    navigate(destination);
  };
  return (
    <main className="auth-page">
      <header className="auth-top">
        <a className="brand-lockup" href="/" aria-label="Empower18 home">
          <BearMark />
          <span>Empower18</span>
        </a>
        <button className="text-button" onClick={() => navigate("/")}>
          <ArrowLeft size={15} /> Back to home
        </button>
      </header>
      <section className="auth-card">
        <h1>Sign in</h1>
        <p className="auth-intro">
          Sign in to access your saved opportunities, tracker and CV.
        </p>
        <div className="mock-preview-note">
          <ShieldCheck size={18} />
          <span>
            <strong>Secure sign-in.</strong> Use your Empower18 account
            credentials.
          </span>
        </div>
        <form className="mock-auth-form" onSubmit={handleSubmit}>
          <label className="field-label" htmlFor="signin-email">
            Email address
          </label>
          <input
            id="signin-email"
            className="text-input"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={event => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
          <label className="field-label" htmlFor="signin-password">
            Password
          </label>
          <input
            id="signin-password"
            className="text-input"
            type="password"
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            required
          />
          <Button className="full-width" type="submit" disabled={loading}>
            {loading ? "Signing in…" : "Sign in"} <ArrowRight size={17} />
          </Button>
        </form>
        {feedback && (
          <p className="mock-feedback" role="status">
            {feedback}
          </p>
        )}
        <p className="mock-signin-prompt">
          New to Empower18?{" "}
          <button className="inline-link" onClick={() => navigate("/start")}>
            Get started
          </button>
        </p>
      </section>
      <p className="onboard-footnote">
        Your account is protected by Empower18 authentication.
      </p>
    </main>
  );
}
