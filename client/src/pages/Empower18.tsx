import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  Bookmark,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Compass,
  GraduationCap,
  HeartHandshake,
  Home as HomeIcon,
  MapPin,
  Menu,
  MessageCircle,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  UserRound,
  X,
} from "lucide-react";
import { lazy, useEffect, useMemo, useRef, useState } from "react";
import { signIn, signUp } from "@/_core/auth";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { getUpcomingDeadlines } from "@shared/upcoming-deadlines";
import { toast } from "sonner";
import { useLocation, useSearchParams } from "wouter";
import { formatDeadlineCountdown, isDeadlineUrgent } from "@shared/deadlines";
import { authRedirectPath } from "@shared/redirects";
import { applyOpportunityMetadata, applyWorkspaceMetadata } from "@/lib/routeMetadata";
import type { JobPostingCandidate } from "@shared/seo";
import {
  OPPORTUNITY_PAGE_SIZE,
  parseOpportunitySearch,
  updateOpportunitySearch,
} from "@shared/opportunity-search";
const CvBuilderWorkspace = lazy(() => import("@/pages/CvBuilder"));

type Category =
  | "Apprenticeship"
  | "University"
  | "Internship"
  | "Job"
  | "Graduate";
type Stage =
  | "Saved"
  | "Preparing"
  | "Applied"
  | "Interview"
  | "Offer"
  | "Rejected"
  | "Withdrawn";
type Opening = {
  id: string;
  category: Category;
  title: string;
  employer: string;
  location: string;
  detail: string;
  closing: string;
  deadlineAt?: string | Date | null;
  level: string;
  pay: string;
  description: string;
  requirements: string[];
  externalApplicationUrl?: string | null;
  canonicalUrl?: string | null;
  sourceName?: string | null;
  sourceOfficialUrl?: string | null;
  sourceLastChecked?: string | Date | null;
  verifiedAt?: string | Date | null;
  minAge?: number | null;
  maxAge?: number | null;
};

type OpportunityApiItem = {
  id: string;
  title: string;
  description: string;
  summary?: string | null;
  type: string;
  category?: string | null;
  route?: string | null;
  location?: string | null;
  district?: string | null;
  deliveryMethod?: string | null;
  requiredSkills?: string[];
  minAge?: number | null;
  maxAge?: number | null;
  educationRequirements?: string | null;
  qualificationRequirements?: string | null;
  compensationText?: string | null;
  applicationDeadlineAt?: string | Date | null;
  externalApplicationUrl?: string | null;
  canonicalUrl?: string | null;
  organisationName?: string | null;
  sourceName?: string | null;
  sourceOfficialUrl?: string | null;
  sourceLastChecked?: string | Date | null;
  verifiedAt?: string | Date | null;
};

function formatOpportunityDate(
  value: string | Date | null | undefined,
  fallback = "No closing date"
) {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? fallback
    : date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

function opportunityCategory(item: OpportunityApiItem): Category {
  const label = item.route || item.category || item.type;
  if (/university|course/i.test(label)) return "University";
  if (/intern|work experience/i.test(label)) return "Internship";
  if (/employment|job|part_time|full_time/i.test(label)) return "Job";
  if (/graduate/i.test(label)) return "Graduate";
  return "Apprenticeship";
}

function toOpening(item: OpportunityApiItem): Opening {
  const category = opportunityCategory(item);
  return {
    id: item.id,
    category,
    title: item.title,
    employer: item.organisationName || "Organisation not supplied",
    location: item.district || item.location || "Location not supplied",
    detail: [item.route || item.type.replaceAll("_", " "), item.deliveryMethod]
      .filter(Boolean)
      .join(" · "),
    closing: formatDeadlineCountdown(item.applicationDeadlineAt),
    deadlineAt: item.applicationDeadlineAt,
    level:
      item.qualificationRequirements ||
      item.route ||
      item.type.replaceAll("_", " "),
    pay: item.compensationText || "Pay details not supplied",
    description: item.description || item.summary || "No description supplied.",
    requirements: [
      item.educationRequirements,
      ...(item.requiredSkills || []),
    ].filter(Boolean) as string[],
    externalApplicationUrl: item.externalApplicationUrl,
    canonicalUrl: item.canonicalUrl,
    sourceName: item.sourceName,
    sourceOfficialUrl: item.sourceOfficialUrl,
    sourceLastChecked: item.sourceLastChecked,
    verifiedAt: item.verifiedAt,
    minAge: item.minAge,
    maxAge: item.maxAge,
  };
}

function isSavedOpportunity(
  saved: Array<{ opportunityId: string }> | undefined,
  id: string
) {
  return Boolean(saved?.some(item => item.opportunityId === id));
}

const routeNames: {
  key: string;
  label: string;
  icon: typeof HomeIcon;
  count?: string;
}[] = [
  { key: "home", label: "Home", icon: HomeIcon },
  { key: "explore", label: "Explore", icon: Compass },
  { key: "tracker", label: "Tracker", icon: ClipboardList },
  { key: "cv", label: "Build", icon: BriefcaseBusiness },
  { key: "mentors", label: "Connect", icon: HeartHandshake },
];

function readStore<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

function useStored<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => readStore(key, fallback));
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* Storage can be unavailable in private browsing. */
    }
  }, [key, value]);
  return [value, setValue] as const;
}

function BearMark({ small = false }: { small?: boolean }) {
  return (
    <span
      className={`bear-mark${small ? " bear-mark-small" : ""}`}
      aria-label="Empower18 bear logo"
    >
      <img src="/empower18-bear-logo.png" alt="" aria-hidden="true" />
    </span>
  );
}

function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "quiet";
}) {
  return (
    <button className={`button button-${variant} ${className}`} {...props}>
      {children}
    </button>
  );
}

function Welcome() {
  const [, navigate] = useLocation();
  const catalogue = trpc.opportunities.summary.useQuery(undefined, {
    staleTime: 60_000,
  });
  const routes = [
    ["Apprenticeships", "Training and paid work", "pink", "A"],
    ["University", "Explore study routes", "lilac", "U"],
    ["Internships", "Explore work experience", "peach", "I"],
    ["Jobs", "Explore local opportunities", "mint", "J"],
    ["Graduate roles", "Explore early-career roles", "pink", "G"],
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
            Explore opportunities across Warwickshire and use your workspace to
            plan your next step after school.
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
          {routes.map(([title, description, color, letter]) => (
            <button
              key={title}
              className={`route-tile tile-${color}`}
              onClick={() => navigate("/app/explore")}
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
                    {item.district || item.location || "Location not supplied"}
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
      </footer>
    </main>
  );
}

const yearGroups = [
  "Year 9",
  "Year 10",
  "Year 11",
  "Year 12",
  "Year 13",
  "Pre-university",
  "University",
  "Post-university",
];
const interests = [
  "Apprenticeships",
  "University",
  "Internships",
  "Jobs",
  "Not sure yet",
];
const situations = [
  "In Year 12",
  "In Year 13, waiting on results",
  "Left school",
  "Other",
];
const skills = [
  "Maths",
  "Design",
  "Helping people",
  "Making things",
  "Writing",
  "Technology",
  "Working outdoors",
  "Problem solving",
];

function Onboarding() {
  const [, navigate] = useLocation();
  const [answers, setAnswers] = useStored("e18-onboarding-v2", {
    name: "",
    age: "",
    yearGroup: "",
    school: "",
    interest: "",
    situation: "",
    skills: [] as string[],
    dream: "",
    postcode: "",
    travel: "10 miles",
  });
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [signupFeedback, setSignupFeedback] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const heading = [
    "",
    "Tell us about yourself",
    "Where do you study?",
    "What are you most interested in?",
    "Where are you right now?",
    "What do you enjoy?",
    "Where can you travel?",
    "Create your account",
  ];
  const helper = [
    "",
    "Add your name and age to personalise this sample plan.",
    "Choose a year group from Year 9 through post-university, and add your school name.",
    "Pick one to start. You can explore the others at any time.",
    "This helps us show the right dates and next steps.",
    "Choose up to three. You can add a dream job too.",
    "So we only show roles you can reach.",
    "Your plan is ready. Your details are sent securely to Empower18 authentication and saved only when you submit them.",
  ];
  const options = step === 3 ? interests : step === 4 ? situations : [];
  const canContinue =
    step === 1
      ? !!answers.name.trim() &&
        Number.isInteger(Number(answers.age)) &&
        Number(answers.age) >= 10 &&
        Number(answers.age) <= 100
      : step === 2
        ? !!answers.yearGroup && !!answers.school.trim()
        : step === 3
          ? !!answers.interest
          : step === 4
            ? !!answers.situation
            : step === 6
              ? !!answers.postcode && !!answers.travel
              : true;
  const choose = (value: string) => {
    if (step === 3) setAnswers({ ...answers, interest: value });
    if (step === 4) setAnswers({ ...answers, situation: value });
    setError("");
  };
  const proceed = () => {
    if (step < 7 && !canContinue) {
      setError(
        step === 1
          ? "Enter your name and age to continue."
          : step === 2
            ? "Choose your year group and add your school name to continue."
            : step === 6
              ? "Add a postcode district and travel distance to continue."
              : "Choose an option or skip for now."
      );
      return;
    }
    if (step < 7) {
      setStep(step + 1);
      setError("");
      return;
    }
    navigate("/app");
  };
  const skip = () => {
    setError("");
    if (step < 6) setStep(step + 1);
    else if (step === 6) setStep(7);
  };
  const handleMockSignup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSignupFeedback("");
    const redirectTo = `${window.location.origin}/verify-email?next=${encodeURIComponent("/onboarding")}`;
    const result = await signUp(signupEmail, signupPassword, {
      name: answers.name,
      redirectTo,
    });
    if (!result.ok) {
      setSignupFeedback(result.error.message);
      return;
    }
    setSignupFeedback(
      result.data.session
        ? "Account created. Your plan is ready."
        : "Account created. Check your email to verify your account."
    );
    window.setTimeout(() => navigate("/verify-email?next=/onboarding"), 700);
  };
  return (
    <main className="onboarding-page">
      <header className="onboard-top">
        <a className="brand-lockup" href="/">
          <BearMark small />
          <span>Empower18</span>
        </a>
        <button className="text-button" onClick={() => navigate("/")}>
          Back to home
        </button>
      </header>
      <div className="onboarding-card">
        <div className="progress-caption">
          <span>Step {step} of 7</span>
          <span>{step < 7 ? "Quick setup" : "One last step"}</span>
        </div>
        <div className="setup-progress" aria-label={`Step ${step} of 7`}>
          {[1, 2, 3, 4, 5, 6, 7].map(item => (
            <span
              key={item}
              className={
                item < step ? "done" : item === step ? "current" : "todo"
              }
            />
          ))}
        </div>
        <h1>{heading[step]}</h1>
        <p className="onboard-helper">{helper[step]}</p>
        {step === 1 && (
          <div className="onboard-profile-fields">
            <label className="field-label" htmlFor="onboard-name">
              Name
              <input
                id="onboard-name"
                className="text-input"
                autoComplete="given-name"
                placeholder="Your name"
                value={answers.name}
                onChange={event => {
                  setAnswers({ ...answers, name: event.target.value });
                  setError("");
                }}
              />
            </label>
            <label className="field-label" htmlFor="onboard-age">
              Age
              <input
                id="onboard-age"
                className="text-input"
                type="number"
                min="10"
                max="100"
                step="1"
                inputMode="numeric"
                placeholder="Your age"
                value={answers.age}
                onChange={event => {
                  setAnswers({ ...answers, age: event.target.value });
                  setError("");
                }}
              />
            </label>
          </div>
        )}
        {step === 2 && (
          <div className="skill-step">
            <label className="field-label" htmlFor="onboard-year">
              Year group
            </label>
            <select
              id="onboard-year"
              className="text-input"
              value={answers.yearGroup}
              onChange={event => {
                setAnswers({ ...answers, yearGroup: event.target.value });
                setError("");
              }}
            >
              <option value="">Choose your year group</option>
              {yearGroups.map(year => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
            <label className="field-label" htmlFor="onboard-school">
              School name
            </label>
            <input
              id="onboard-school"
              className="text-input"
              autoComplete="organization"
              placeholder="Your school or institution"
              value={answers.school}
              onChange={event => {
                setAnswers({ ...answers, school: event.target.value });
                setError("");
              }}
            />
          </div>
        )}
        {(step === 3 || step === 4) && (
          <div
            className="selection-list"
            role="radiogroup"
            aria-label={heading[step]}
          >
            {options.map(item => (
              <button
                key={item}
                type="button"
                role="radio"
                aria-checked={
                  (step === 3 ? answers.interest : answers.situation) === item
                }
                className={`selection-card ${(step === 3 ? answers.interest : answers.situation) === item ? "selected" : ""}`}
                onClick={() => choose(item)}
              >
                <span className="radio-dot" />
                {item}
              </button>
            ))}
          </div>
        )}
        {step === 5 && (
          <div className="skill-step">
            <div
              className="chip-cloud"
              aria-label="Choose up to three subjects or skills"
            >
              {skills.map(skill => {
                const selected = answers.skills.includes(skill);
                return (
                  <button
                    key={skill}
                    type="button"
                    className={`filter-chip ${selected ? "is-selected" : ""}`}
                    aria-pressed={selected}
                    onClick={() =>
                      setAnswers({
                        ...answers,
                        skills: selected
                          ? answers.skills.filter(x => x !== skill)
                          : answers.skills.length < 3
                            ? [...answers.skills, skill]
                            : answers.skills,
                      })
                    }
                  >
                    {selected && <Check size={15} />}
                    {skill}
                  </button>
                );
              })}
            </div>
            <label className="field-label" htmlFor="dream">
              Dream job (optional)
            </label>
            <input
              id="dream"
              className="text-input"
              placeholder="e.g. engineer, designer, nurse"
              value={answers.dream}
              onChange={event =>
                setAnswers({ ...answers, dream: event.target.value })
              }
            />
          </div>
        )}
        {step === 6 && (
          <div className="location-step">
            <label className="field-label" htmlFor="postcode">
              Postcode district
            </label>
            <input
              id="postcode"
              className="text-input"
              placeholder="For example, CV32"
              value={answers.postcode}
              onChange={event =>
                setAnswers({
                  ...answers,
                  postcode: event.target.value.toUpperCase().slice(0, 4),
                })
              }
            />
            <span className="field-help">
              We only store the district, not your full address.
            </span>
            <fieldset className="travel-options">
              <legend>How far can you travel?</legend>
              {[
                "5 miles",
                "10 miles",
                "20 miles",
                "Anywhere in Warwickshire",
              ].map(distance => (
                <label key={distance}>
                  <input
                    type="radio"
                    name="travel"
                    checked={answers.travel === distance}
                    onChange={() =>
                      setAnswers({ ...answers, travel: distance })
                    }
                  />
                  {distance}
                </label>
              ))}
            </fieldset>
          </div>
        )}
        {step === 7 && (
          <div className="mock-signup">
            <div className="mock-preview-note">
              <ShieldCheck size={18} />
              <span>
                <strong>Secure account creation.</strong> Your details are sent
                to Empower18 authentication.
              </span>
            </div>
            <form className="mock-auth-form" onSubmit={handleMockSignup}>
              <label className="field-label" htmlFor="signup-email">
                Email address
              </label>
              <input
                id="signup-email"
                className="text-input"
                type="email"
                placeholder="you@example.com"
                value={signupEmail}
                onChange={event => setSignupEmail(event.target.value)}
                autoComplete="email"
                required
              />
              <label className="field-label" htmlFor="signup-password">
                Create a password
              </label>
              <input
                id="signup-password"
                className="text-input"
                type="password"
                autoComplete="new-password"
                placeholder="Choose a secure password"
                value={signupPassword}
                onChange={event => setSignupPassword(event.target.value)}
                required
              />
              <Button className="full-width" type="submit">
                Create account <ArrowRight size={17} />
              </Button>
            </form>
            {signupFeedback && (
              <p className="mock-feedback" role="status">
                {signupFeedback}
              </p>
            )}
            <p className="mock-signin-prompt">
              Already have an account?{" "}
              <button
                type="button"
                className="inline-link"
                onClick={() => navigate("/signin")}
              >
                Sign in
              </button>
            </p>
            <button
              className="text-button account-skip"
              onClick={() => navigate("/app/explore")}
            >
              Browse without signing up
            </button>
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            <span />
            {error}
          </p>
        )}
        {step < 7 && (
          <div className="onboard-actions">
            <Button
              variant="secondary"
              onClick={() => (step === 1 ? navigate("/") : setStep(step - 1))}
            >
              <ArrowLeft size={16} /> Back
            </Button>
            <div>
              <button className="text-button" onClick={skip}>
                Skip for now
              </button>
              <Button onClick={proceed}>
                Continue <ArrowRight size={16} />
              </Button>
            </div>
          </div>
        )}
      </div>
      <p className="onboard-footnote">
        Preview experience · Your onboarding answers stay in this browser
      </p>
    </main>
  );
}

function SignInMock() {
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

function Sidebar({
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

function MobileTabs({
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

function RightPanel({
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
            <h3>{savedCount && trackedCount ? "Your next steps are underway" : "Build your next-step plan"}</h3>
          </div>
        </div>
        {progressLoading ? <p className="field-hint" role="status" aria-busy="true">Checking your saved and tracked records…</p> : progressFailed ? <div className="field-hint" role="alert">We could not check your saved and tracked records. <button className="text-button" type="button" onClick={onRetry}>Try again</button></div> : <p className="field-hint">
          {savedCount} saved opportunit{savedCount === 1 ? "y" : "ies"} · {trackedCount} tracked application{trackedCount === 1 ? "" : "s"}
        </p>}
        {!progressLoading && !progressFailed && <ul className="progress-checklist" aria-label="Next-step progress">
          <li>{savedCount > 0 ? "Complete" : "Next"}: save a published opportunity</li>
          <li>{trackedCount > 0 ? "Complete" : "Next"}: add an application to your tracker</li>
        </ul>}
        <Button
          className="panel-cta"
          onClick={() => navigate(trackedCount ? "/app/tracker" : "/app/explore")}
        >
          {trackedCount ? "Open tracker" : "Browse openings"}{" "}
          <ArrowRight size={15} />
        </Button>
      </section>
    </aside>
  );
}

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

function HomeScreen({
  navigate,
  savedIds,
  toggleSave,
  displayName,
  opportunities,
  loading,
  failed,
  hasPreferences,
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
      opportunities.map(toOpening).filter(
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
            <p>Checking currently published opportunities for your selected routes.</p>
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
                : hasPreferences
                  ? "No live matches for your selected routes"
                  : "No route preferences saved yet"
            }
            text={
              opportunities.length
                ? "Try another pathway or browse all openings."
                : hasPreferences
                  ? "There are no currently published catalogue listings for those routes. You can still explore all published opportunities."
                  : "Choose routes in onboarding to personalize matches, or explore every published opportunity now."
            }
            action={opportunities.length ? "Browse pathways" : hasPreferences ? "Explore all opportunities" : "Choose routes"}
            onAction={() => navigate(opportunities.length || hasPreferences ? "/app/explore" : "/onboarding")}
          />
        )}
      </div>
    </>
  );
}

function PathwaysScreen({ navigate }: { navigate: (path: string) => void }) {
  const { user } = useAuth();
  const [urlParams, setUrlParams] = useSearchParams();
  const rawSearch = urlParams.toString();
  const filters = trpc.opportunities.filters.useQuery();
  const parsedSearch = useMemo(
    () => parseOpportunitySearch(rawSearch, filters.data),
    [rawSearch, filters.data]
  );
  const searchState = parsedSearch.state;
  const [searchDraft, setSearchDraft] = useState(searchState.search ?? "");

  useEffect(() => {
    setSearchDraft(searchState.search ?? "");
  }, [searchState.search]);

  useEffect(() => {
    if (!filters.data || parsedSearch.normalizedSearch === rawSearch) return;
    setUrlParams(parsedSearch.normalizedSearch, { replace: true });
  }, [filters.data, parsedSearch.normalizedSearch, rawSearch, setUrlParams]);

  useEffect(() => {
    const nextSearch = searchDraft.trim().slice(0, 120);
    if (nextSearch === (searchState.search ?? "")) return;
    const timer = window.setTimeout(() => {
      setUrlParams(
        current =>
          updateOpportunitySearch(
            current.toString(),
            { q: nextSearch || null },
            filters.data
          ),
        { replace: true }
      );
    }, 250);
    return () => window.clearTimeout(timer);
  }, [filters.data, searchDraft, searchState.search, setUrlParams]);

  const updateParams = (
    patch: Parameters<typeof updateOpportunitySearch>[1],
    replace = false
  ) => {
    setUrlParams(
      current =>
        updateOpportunitySearch(current.toString(), patch, filters.data),
      { replace }
    );
  };

  const query = trpc.opportunities.list.useQuery(
    {
      search: searchState.search,
      route: (searchState.route || undefined) as never,
      category: searchState.category,
      type: (searchState.type || undefined) as never,
      district: (searchState.district || undefined) as never,
      page: searchState.page,
      pageSize: OPPORTUNITY_PAGE_SIZE,
      sort: searchState.sort,
    },
    { enabled: Boolean(filters.data) }
  );
  const saved = trpc.opportunities.savedList.useQuery(undefined, {
    enabled: Boolean(user),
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
  const toggleSave = (id: string) => {
    if (!user) {
      toast.error("Sign in to save opportunities.");
      return;
    }
    const current = isSavedOpportunity(saved.data, id);
    (current ? unsave : save).mutate({ opportunityId: id });
  };
  const list = (query.data?.items || []).map(item =>
    toOpening(item as OpportunityApiItem)
  );
  const total = query.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / OPPORTUNITY_PAGE_SIZE));

  useEffect(() => {
    if (query.data && searchState.page > pageCount) {
      setUrlParams(
        current =>
          updateOpportunitySearch(
            current.toString(),
            { page: pageCount },
            filters.data
          ),
        { replace: true }
      );
    }
  }, [filters.data, pageCount, query.data, searchState.page, setUrlParams]);

  const clear = () => {
    setSearchDraft("");
    updateParams({
      q: null,
      route: null,
      category: null,
      type: null,
      district: null,
      sort: null,
    });
  };
  const loading = filters.isLoading || query.isLoading;
  const failed = filters.isError || query.isError;

  return (
    <>
      <div className="page-heading">
        <h1>Find the role.</h1>
        <p>
          Published opportunities across Warwickshire.{" "}
          <span className="sample-tag">Live catalogue</span>
        </p>
      </div>
      <label className="search-field">
        <Search size={19} />
        <span className="sr-only">Search openings</span>
        <input
          value={searchDraft}
          onChange={event => setSearchDraft(event.target.value)}
          placeholder="Search roles, employers or places"
        />
      </label>
      <div className="explore-filters">
        <div className="filter-row" role="group" aria-label="Filter by route">
          <button
            aria-pressed={!searchState.route}
            className={`filter-chip ${!searchState.route ? "is-selected" : ""}`}
            onClick={() => updateParams({ route: null })}
          >
            All routes
          </button>
          {(filters.data?.routes || []).map(item => (
            <button
              key={item}
              aria-pressed={searchState.route === item}
              className={`filter-chip ${searchState.route === item ? "is-selected" : ""}`}
              onClick={() => updateParams({ route: item })}
            >
              {item}
            </button>
          ))}
        </div>
        <label className="select-wrap">
          <span className="sr-only">District</span>
          <select
            value={searchState.district ?? ""}
            onChange={event =>
              updateParams({ district: event.target.value || null })
            }
          >
            <option value="">All Warwickshire</option>
            {(filters.data?.districts || []).map(item => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
        <label className="select-wrap">
          <span className="sr-only">Category</span>
          <select
            value={searchState.category ?? ""}
            onChange={event =>
              updateParams({ category: event.target.value || null })
            }
          >
            <option value="">All categories</option>
            {(filters.data?.categories || []).map(item => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
        <label className="select-wrap">
          <span className="sr-only">Opportunity type</span>
          <select
            value={searchState.type ?? ""}
            onChange={event =>
              updateParams({ type: event.target.value || null })
            }
          >
            <option value="">All types</option>
            {(filters.data?.types || []).map(item => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
        <label className="select-wrap">
          <span className="sr-only">Sort</span>
          <select
            value={searchState.sort}
            onChange={event => updateParams({ sort: event.target.value })}
          >
            <option value="closing_soonest">Closing soonest</option>
            <option value="newest">Newest</option>
            <option value="title">A–Z</option>
          </select>
          <ChevronDown size={15} />
        </label>
      </div>
      <div className="list-result-label" aria-live="polite">
        {loading
          ? "Loading published opportunities…"
          : `${total} published opportunit${total === 1 ? "y" : "ies"}`}
      </div>
      {failed && (
        <EmptyState
          title="We could not load opportunities"
          text="Try again in a moment."
          action="Retry"
          onAction={() => {
            void filters.refetch();
            void query.refetch();
          }}
        />
      )}
      {!failed && loading && (
        <ul
          className="opening-list"
          aria-label="Loading opportunities"
          aria-busy="true"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <li className="opening-skeleton" key={index} aria-hidden="true">
              <span />
              <span />
              <span />
            </li>
          ))}
        </ul>
      )}
      {!failed && !loading && (
        <ul className="opening-list">
          {list.map(item => (
            <li
              key={item.id}
              className={`opening-row pastel-${item.category === "Internship" ? "peach" : item.category === "University" ? "lilac" : item.category === "Job" ? "mint" : "pink"}`}
            >
              <span className="list-category">{item.category}</span>
              <button
                className="opening-row-title"
                onClick={() => navigate(`/app/opening/${item.id}`)}
              >
                <strong>{item.title}</strong>
                <span>
                  {item.employer} · {item.location} · {item.detail}
                </span>
                <small>
                  {item.sourceName || "Source not recorded"} · Checked{" "}
                  {formatOpportunityDate(
                    item.sourceLastChecked,
                    "check date unavailable"
                  )}{" "}
                  · Verified{" "}
                  {formatOpportunityDate(
                    item.verifiedAt,
                    "verification unavailable"
                  )}
                </small>
              </button>
              <span className="status-tag">{item.closing}</span>
              <button
                className={`save-button ${isSavedOpportunity(saved.data, item.id) ? "saved" : ""}`}
                aria-label={`${isSavedOpportunity(saved.data, item.id) ? "Remove" : "Save"} ${item.title}`}
                aria-pressed={isSavedOpportunity(saved.data, item.id)}
                onClick={() => toggleSave(item.id)}
              >
                <Bookmark
                  size={18}
                  fill={
                    isSavedOpportunity(saved.data, item.id)
                      ? "currentColor"
                      : "none"
                  }
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!loading && !failed && !list.length && (
        <EmptyState
          title="No published opportunities match those filters"
          text="Try widening your search or clearing a filter."
          action="Clear filters"
          onAction={clear}
        />
      )}
      {!failed && !loading && total > 0 && (
        <nav className="explore-pagination" aria-label="Opportunity pages">
          <button
            type="button"
            onClick={() =>
              updateParams({ page: Math.max(1, searchState.page - 1) })
            }
            disabled={searchState.page <= 1}
          >
            Previous
          </button>
          <span aria-live="polite">
            Page {searchState.page} of {pageCount}
          </span>
          <button
            type="button"
            onClick={() =>
              updateParams({ page: Math.min(pageCount, searchState.page + 1) })
            }
            disabled={searchState.page >= pageCount}
          >
            Next
          </button>
        </nav>
      )}
      <p className="data-note">
        <ShieldCheck size={15} />
        Live listings are published only after source verification and review.
      </p>
    </>
  );
}

function OpeningDetail({
  id,
  navigate,
}: {
  id: string;
  navigate: (path: string) => void;
}) {
  const { user } = useAuth();
  const query = trpc.opportunities.getById.useQuery(
    { id },
    { enabled: Boolean(id) }
  );
  const saved = trpc.opportunities.isSaved.useQuery(
    { opportunityId: id },
    { enabled: Boolean(user && id) }
  );
  const related = trpc.opportunities.related.useQuery(
    { id },
    { enabled: Boolean(id) }
  );
  useEffect(() => {
    applyOpportunityMetadata(
      id,
      (query.data as JobPostingCandidate | null | undefined) ?? null,
      query.isError
    );
  }, [id, query.data, query.isError]);
  const utils = trpc.useUtils();
  const save = trpc.opportunities.save.useMutation({
    onSuccess: () =>
      utils.opportunities.isSaved.invalidate({ opportunityId: id }),
  });
  const unsave = trpc.opportunities.unsave.useMutation({
    onSuccess: () =>
      utils.opportunities.isSaved.invalidate({ opportunityId: id }),
  });
  const track = trpc.applications.create.useMutation({
    onSuccess: () => {
      utils.applications.list.invalidate();
      toast.success("Added to your private application tracker.");
    },
    onError: error => toast.error(error.message),
  });
  if (query.isLoading)
    return (
      <div className="empty-state" role="status" aria-busy="true">
        <Search size={28} />
        <h3>Loading opportunity…</h3>
        <p>Checking the published catalogue.</p>
      </div>
    );
  const raw = query.data as OpportunityApiItem | null | undefined;
  if (query.isError)
    return (
      <div className="empty-state">
        <Search size={28} />
        <h3>We could not load this opportunity.</h3>
        <p>The live catalogue could not be reached. Try again, or return to Explore.</p>
        <Button variant="secondary" onClick={() => void query.refetch()}>
          Try again
        </Button>
        <Button variant="secondary" onClick={() => navigate("/app/explore")}>
          Back to opportunities
        </Button>
      </div>
    );
  if (!raw)
    return (
      <div className="empty-state">
        <Search size={28} />
        <h3>This opportunity is no longer published.</h3>
        <p>It may have expired, been paused or returned for review.</p>
        <Button variant="secondary" onClick={() => navigate("/app/explore")}>Back to opportunities</Button>
      </div>
    );
  const opening = toOpening(raw);
  const currentSaved = Boolean(saved.data);
  const toggle = () => {
    if (!user) {
      toast.error("Sign in to save opportunities.");
      return;
    }
    (currentSaved ? unsave : save).mutate({ opportunityId: id });
  };
  return (
    <>
      <div className="breadcrumb">
        <button
          className="text-button"
          onClick={() => navigate("/app/explore")}
        >
          <ArrowLeft size={15} />
          Openings
        </button>
        <span>/</span>
        <span>{opening.category}</span>
      </div>
      <div className="detail-heading">
        <div>
          <p className="employer-line">
            {opening.employer}{" "}
            {opening.verifiedAt && (
              <span className="sample-verified">
                <ShieldCheck size={15} />
                Source verified {formatOpportunityDate(opening.verifiedAt)}
              </span>
            )}
          </p>
          <h1>{opening.title}</h1>
          <p className="detail-loc">
            <MapPin size={16} />
            {opening.location}
          </p>
        </div>
        <span className="status-tag">{opening.closing}</span>
      </div>
      <div className="fact-grid">
        <Fact label="Closing date" value={opening.closing} tone="pink" />
        <Fact label="Pay" value={opening.pay} tone="peach" />
        <Fact label="Route" value={opening.level} tone="lilac" />
        <Fact label="Where" value={opening.location} tone="mint" />
      </div>
      <section
        className="source-meta"
        aria-label="Listing source and verification"
      >
        <p>
          <strong>Source:</strong> {opening.sourceName || "Source not recorded"}
        </p>
        <p>
          <strong>Last checked:</strong>{" "}
          {formatOpportunityDate(
            opening.sourceLastChecked,
            "Check date unavailable"
          )}
        </p>
        <p>
          <strong>Verification:</strong>{" "}
          {formatOpportunityDate(
            opening.verifiedAt,
            "Verification date unavailable"
          )}
        </p>
        {(opening.canonicalUrl ||
          opening.sourceOfficialUrl ||
          opening.externalApplicationUrl) && (
          <a
            href={
              opening.canonicalUrl ||
              opening.sourceOfficialUrl ||
              opening.externalApplicationUrl ||
              undefined
            }
            target="_blank"
            rel="noopener noreferrer"
          >
            View original organisation listing
          </a>
        )}
      </section>
      <div className="detail-columns">
        <div className="detail-main">
          <section className="content-block">
            <h2>What you'll do</h2>
            <p>{opening.description}</p>
          </section>
          <section className="content-block">
            <h2>What you need</h2>
            <ul className="check-list">
              {(opening.requirements.length
                ? opening.requirements
                : ["Check the official listing for current requirements."]
              ).map(item => (
                <li key={item}>
                  <span className="check-circle">
                    <Check size={14} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </section>
          <section className="content-block similar-block">
            <h2>Similar openings</h2>
            {related.isLoading && <p role="status" aria-busy="true">Checking for related published openings…</p>}
            {related.isError && <p role="alert">Related openings could not be checked. <button className="text-button" type="button" onClick={() => void related.refetch()}>Try again</button></p>}
            {(related.data || []).map(item => {
              const relatedOpening = toOpening(item as OpportunityApiItem);
              return (
                <button
                  key={relatedOpening.id}
                  className="similar-row"
                  onClick={() => navigate(`/app/opening/${relatedOpening.id}`)}
                >
                  <span>
                    <strong>{relatedOpening.title}</strong>
                    <small>
                      {relatedOpening.employer} · {relatedOpening.location}
                    </small>
                  </span>
                  <span className="status-tag">{relatedOpening.closing}</span>
                </button>
              );
            })}
            {!related.isLoading && !related.isError && !related.data?.length && <p>No related published opportunities are available right now.</p>}
          </section>
        </div>
        <aside className="detail-actions">
          <Button onClick={toggle}>
            <Bookmark size={17} fill={currentSaved ? "currentColor" : "none"} />
            {currentSaved ? "Saved to my tracker" : "Save opportunity"}
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              opening.externalApplicationUrl &&
              window.open(
                opening.externalApplicationUrl,
                "_blank",
                "noopener,noreferrer"
              )
            }
            disabled={!opening.externalApplicationUrl}
          >
            Open official application
          </Button>
          <Button variant="secondary" onClick={() => navigate("/app/cv")}>
            Tailor my CV
          </Button>
          <Button
            variant="quiet"
            onClick={() => track.mutate({ opportunityId: id })}
            disabled={track.isPending}
          >
            {track.isPending ? "Adding…" : "Add to application tracker"}
          </Button>
          <p>
            Empower18 does not submit applications. Always review the original
            organisation listing before applying.
          </p>
        </aside>
      </div>
      <p className="source-note">
        Source: {raw.sourceName || "Verified opportunity source"}
        {raw.sourceLastChecked
          ? ` · checked ${formatOpportunityDate(raw.sourceLastChecked)}`
          : ""}
      </p>
    </>
  );
}

function Fact({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: string;
}) {
  return (
    <div className={`fact-tile pastel-${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function TrackerScreen({
  navigate,
}: {
  savedIds?: string[];
  stages?: Record<string, Stage>;
  setStages?: (x: Record<string, Stage>) => void;
  navigate: (path: string) => void;
}) {
  const applications = trpc.applications.list.useQuery();
  const utils = trpc.useUtils();
  const updateStage = trpc.applications.updateStage.useMutation({
    onSuccess: () => {
      utils.applications.list.invalidate();
      toast.success("Application stage updated.");
    },
    onError: error => toast.error(error.message),
  });
  const stageLabels: Record<string, Stage> = {
    interested: "Saved",
    started: "Preparing",
    submitted: "Applied",
    under_review: "Applied",
    interview: "Interview",
    offer: "Offer",
    rejected: "Rejected",
    withdrawn: "Withdrawn",
  };
  const visualStages: Stage[] = [
    "Saved",
    "Preparing",
    "Applied",
    "Interview",
    "Offer",
    "Rejected",
    "Withdrawn",
  ];
  const items = applications.data || [];
  return (
    <>
      <div className="page-heading heading-with-actions">
        <div>
          <h1>Opportunity tracker</h1>
          <p>Keep your real applications and next steps together.</p>
        </div>
        <Button variant="secondary" onClick={() => navigate("/app/explore")}>
          Add opportunity <ArrowRight size={16} />
        </Button>
      </div>
      <div className="tracker-summary">
        <strong>{items.length} tracked opportunities</strong>
        <span>·</span>
        <span>Private to your account</span>
        <span>·</span>
        <span>{applications.isLoading ? "Loading…" : "Updated just now"}</span>
      </div>
      <div className="tracker-switch" role="group" aria-label="Tracker layout">
        <button
          type="button"
          className="filter-chip is-selected"
          aria-pressed="true"
        >
          Board
        </button>
        <button
          type="button"
          className="filter-chip"
          aria-pressed="false"
          disabled
        >
          List (coming soon)
        </button>
      </div>
      {applications.isLoading && (
        <div className="empty-state" role="status" aria-busy="true">
          <h3>Loading your tracker…</h3>
        </div>
      )}
      {applications.isError && (
        <EmptyState
          title="We could not load your tracker"
          text="Your saved records have not been changed. Try again to reload them."
          action="Try again"
          onAction={() => void applications.refetch()}
        />
      )}
      {!applications.isLoading && !applications.isError && !items.length && (
        <EmptyState
          title="Your tracker is empty"
          text="Save an opportunity or add one to start tracking your next step."
          action="Explore opportunities"
          onAction={() => navigate("/app/explore")}
        />
      )}{" "}
      {!applications.isLoading && !applications.isError && items.length > 0 && (
        <div className="tracker-board">
          {visualStages.map(stage => (
            <section className="tracker-column" key={stage}>
              <div className="column-heading">
                <h2>{stage}</h2>
                <span>
                  {
                    items.filter(item => stageLabels[item.stage] === stage)
                      .length
                  }
                </span>
              </div>
              {items
                .filter(item => stageLabels[item.stage] === stage)
                .map(item => (
                  <article className="tracker-card" key={item.id}>
                    <div className="tracker-card-top">
                      <span className="list-category">
                        {item.opportunity.title}
                      </span>
                      <span className="sample-mini">Private</span>
                    </div>
                    <button
                      className="opening-row-title"
                      onClick={() =>
                        navigate(`/app/opening/${item.opportunity.id}`)
                      }
                    >
                      <strong>{item.opportunity.title}</strong>
                      <span>
                        {item.opportunity.location || "Location not supplied"}
                      </span>
                    </button>
                    <span className="tracker-deadline">
                      {item.opportunity.applicationDeadlineAt
                        ? `Closes ${formatOpportunityDate(item.opportunity.applicationDeadlineAt)}`
                        : "No closing date supplied"}
                    </span>
                    <label className="stage-select-label">
                      Move to{" "}
                      <select
                        aria-label={`Stage for ${item.opportunity.title}`}
                        value={item.stage}
                        onChange={e =>
                          updateStage.mutate({
                            applicationId: item.id,
                            stage: e.target.value as never,
                          })
                        }
                      >
                        {[
                          "interested",
                          "started",
                          "submitted",
                          "under_review",
                          "interview",
                          "offer",
                          "rejected",
                          "withdrawn",
                        ].map(value => (
                          <option key={value} value={value}>
                            {value.replaceAll("_", " ")}
                          </option>
                        ))}
                      </select>
                    </label>
                  </article>
                ))}
            </section>
          ))}
        </div>
      )}
      <p className="data-note">
        <ShieldCheck size={15} />
        Application stages and records are stored in your production account.
      </p>
    </>
  );
}

function LetterScreen() {
  return (
    <>
      <div className="page-heading">
        <h1>Cover letter</h1>
        <p>
          This visual workspace is ready for a connected cover-letter record.
        </p>
      </div>
      <div className="empty-state">
        <span className="empty-icon">
          <Bookmark size={24} />
        </span>
        <h2>Cover-letter persistence is not available</h2>
        <p>
          There is no production cover-letter procedure in the current backend,
          so no draft is saved or presented here.
        </p>
        <Button
          variant="secondary"
          onClick={() => window.location.assign("/app/cv")}
        >
          Use your CV instead <ArrowRight size={16} />
        </Button>
      </div>
    </>
  );
}

function UCASScreen() {
  return (
    <>
      <div className="page-heading">
        <h1>UCAS personal statement</h1>
        <p>Keep your application work in a supported, truthful workspace.</p>
      </div>
      <div className="empty-state">
        <span className="empty-icon">
          <Bookmark size={24} />
        </span>
        <h2>UCAS persistence is not available</h2>
        <p>
          The production backend does not currently provide a UCAS statement
          procedure. No sample answers are shown.
        </p>
        <Button
          variant="secondary"
          onClick={() => window.location.assign("/app/explore")}
        >
          Explore opportunities <ArrowRight size={16} />
        </Button>
      </div>
    </>
  );
}

function GuidesScreen({ navigate }: { navigate: (path: string) => void }) {
  const resources = trpc.resources.list.useQuery({ kind: "career" });
  return (
    <>
      <div className="page-heading">
        <h1>Work experience guides</h1>
        <p>Official resources and practical next steps from the programme.</p>
      </div>
      {resources.isLoading && (
        <div className="empty-state" role="status" aria-busy="true">
          <h3>Loading guides…</h3>
        </div>
      )}
      {resources.isError && (
        <EmptyState
          title="We could not load the published guides"
          text="Try again to check the current programme resources."
          action="Try again"
          onAction={() => void resources.refetch()}
        />
      )}
      {!resources.isLoading && !resources.isError && !resources.data?.length && (
        <EmptyState
          title="No guides are published yet"
          text="Check back after the next content review."
          action="Back to home"
          onAction={() => navigate("/app")}
        />
      )}
      <div className="guide-grid">
        {(resources.data || []).map((resource: any) => (
          <article className="guide-card pastel-lilac" key={resource.id}>
            <span className="guide-category">
              {resource.organisation || resource.kind}
            </span>
            <h2>{resource.title}</h2>
            <p>{resource.summary}</p>
            <div className="guide-card-bottom">
              <span>
                {resource.reviewedAt
                  ? `Reviewed ${formatOpportunityDate(resource.reviewedAt)}`
                  : "Official resource"}
              </span>
              <a
                className="round-arrow"
                aria-label={`Open ${resource.title}`}
                href={resource.officialUrl || resource.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                <ArrowRight size={17} />
              </a>
            </div>
          </article>
        ))}
      </div>
      <p className="data-note">
        <ShieldCheck size={15} />
        Official links and review information come from production resource
        records.
      </p>
    </>
  );
}

function MentorsScreen() {
  const [requestType, setRequestType] = useState<
    "career_advice" | "group_event" | "support_referral"
  >("career_advice");
  const [message, setMessage] = useState("");
  const request = trpc.mentoring.request.useMutation({
    onSuccess: () => {
      setMessage("");
      toast.success("Request sent to the programme team.");
    },
    onError: error => toast.error(error.message),
  });
  const options = [
    [
      "career_advice",
      "Career advice",
      "Ask for guidance about routes, training or work.",
    ],
    [
      "group_event",
      "Group event",
      "Request a supported programme event or session.",
    ],
    [
      "support_referral",
      "Support referral",
      "Ask the programme team for help finding the right support.",
    ],
  ] as const;
  return (
    <>
      <div className="page-heading">
        <h1>Connect</h1>
        <p>
          Request staff-mediated support. Private contact details are not
          shared.
        </p>
      </div>
      <div className="mentor-grid">
        {options.map(([value, title, description]) => (
          <article
            className={`mentor-card ${requestType === value ? "selected" : ""}`}
            key={value}
          >
            <div className="mentor-avatar">
              <HeartHandshake size={24} />
            </div>
            <h2>{title}</h2>
            <p>{description}</p>
            <button
              className="button button-secondary"
              onClick={() => setRequestType(value)}
            >
              Choose <MessageCircle size={16} />
            </button>
          </article>
        ))}
      </div>
      <section className="mentor-request">
        <label className="field-label" htmlFor="mentor-message">
          What would you like help with?
        </label>
        <textarea
          id="mentor-message"
          className="text-area"
          rows={5}
          minLength={10}
          maxLength={3000}
          value={message}
          onChange={e => setMessage(e.target.value)}
          placeholder="Tell the programme team what you would like to know…"
        />
        <p className="privacy-note">
          <ShieldCheck size={16} />
          Your request is reviewed by staff first. Do not include your phone
          number or address.
        </p>
        <Button
          onClick={() =>
            request.mutate({ requestType, message: message.trim() })
          }
          disabled={message.trim().length < 10 || request.isPending}
        >
          {request.isPending ? "Sending…" : "Send request"}{" "}
          <ArrowRight size={15} />
        </Button>
      </section>
    </>
  );
}

function AlertsScreen() {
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
      <div className="alerts-layout">
        <section className="alerts-list">
          <h2>Upcoming tracker deadlines</h2>
          {preferences.isLoading ? (
            <p role="status" aria-busy="true">Checking your saved reminder settings…</p>
          ) : preferences.isError ? (
            <div role="alert">We could not load your reminder settings. <button type="button" onClick={() => void preferences.refetch()}>Retry</button></div>
          ) : !prefs?.inAppEnabled || !prefs?.deadlineReminders ? (
            <p>In-app deadline reminders are turned off in your settings.</p>
          ) : applications.isLoading ? (
            <p role="status" aria-busy="true">Loading your tracked deadlines…</p>
          ) : applications.isError ? (
            <div role="alert">We could not load tracked deadlines. Try again. <button type="button" onClick={() => void applications.refetch()}>Retry</button></div>
          ) : upcoming.length ? (
            upcoming.map(item => (
              <article className="alert-row" key={`deadline-${item.id}`}>
                <div className="alert-icon"><Bell size={17} /></div>
                <div>
                  <strong>{item.title}</strong>
                  <span>Application closes {formatOpportunityDate(item.deadline!)}</span>
                </div>
                <button className="countdown-tag" type="button" onClick={() => window.location.assign(`/app/opening/${item.id}`)}>View</button>
              </article>
            ))
          ) : (
            <p>No tracked opportunity deadlines are coming up in the next 30 days.</p>
          )}
          <p className="data-note">These reminders are calculated from your saved tracker and do not send email or push messages.</p>
        </section>
        <section className="alerts-list">
          <h2>Recent notifications</h2>
          {notifications.isLoading && <p>Loading notifications…</p>}
          {!notifications.isLoading && !notifications.data?.length && (
            <p>No notifications yet.</p>
          )}
          {notifications.data?.map((item: any) => (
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
          <label className="setting-row setting-row-disabled">
            <span>Email updates <small>Unavailable pending approval</small></span>
            <input type="checkbox" checked={false} disabled aria-label="Email updates unavailable" readOnly />
          </label>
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

function ProfileScreen() {
  const utils = trpc.useUtils();
  const profile = trpc.profile.me.useQuery();
  const accountExport = trpc.account.exportData.useQuery(undefined, {
    enabled: false,
    retry: false,
  });
  const update = trpc.profile.update.useMutation({
    onSuccess: () => {
      profile.refetch();
      toast.success("Profile saved.");
    },
    onError: error => toast.error(error.message),
  });
  const [name, setName] = useState("");
  const [calm, setCalm] = useStored("e18-calm-mode", false);
  const [large, setLarge] = useStored("e18-large-text", false);
  useEffect(() => {
    setName(profile.data?.profile?.displayName || "");
  }, [profile.data?.profile?.displayName]);
  useEffect(() => {
    document.documentElement.classList.toggle("large-text", large);
    return () => document.documentElement.classList.remove("large-text");
  }, [large]);
  const student = profile.data?.studentProfile;
  const routes = student?.routesOfInterest || [];
  const downloadAccountData = async () => {
    const result = await accountExport.refetch();
    if (result.error || !result.data) {
      utils.account.exportData.reset();
      toast.error("We could not prepare your export. Please try again.");
      return;
    }
    const blob = new Blob([JSON.stringify(result.data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `empower18-account-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    utils.account.exportData.reset();
    toast.success("Your account data export has been downloaded.");
  };
  return (
    <>
      <div className="page-heading">
        <h1>Profile</h1>
        <p>Manage your details and display settings.</p>
      </div>
      <div className="profile-layout">
        <section className="profile-card">
          <div className="avatar avatar-panel">
            {(name || "?").slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h2>
              {name || "Your profile"}{" "}
              <span className="sample-tag">Production account</span>
            </h2>
            <p>
              {student?.educationLevel || "Student profile"} ·{" "}
              {student?.district || "District not set"}
            </p>
          </div>
          <div className="profile-field">
            <label className="field-label" htmlFor="profile-name">
              Display name
            </label>
            <input
              id="profile-name"
              className="text-input"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Your name"
            />
          </div>
          <div className="profile-field">
            <label className="field-label">Routes you follow</label>
            <div className="chip-cloud">
              {routes.length ? (
                routes.map(route => (
                  <span className="filter-chip is-selected" key={route}>
                    {route}
                  </span>
                ))
              ) : (
                <span className="field-hint">
                  Complete onboarding to add routes.
                </span>
              )}
            </div>
          </div>
          <Button
            onClick={() => update.mutate({ displayName: name.trim() || null })}
            disabled={update.isPending}
          >
            {update.isPending ? "Saving…" : "Save profile"}
          </Button>
          <p className="privacy-note">
            <ShieldCheck size={16} />
            Your answers are private and protected by production permissions.
          </p>
          <div className="profile-export">
            <h3>Your Empower18 data</h3>
            <p>The JSON export contains application-managed profile, saved opportunity, tracker, CV, pathway, mentoring request and notification data. It excludes sign-in records, operational logs, backups and binary file contents.</p>
            <Button variant="secondary" onClick={() => void downloadAccountData()} disabled={accountExport.isFetching}>
              <ArrowDownToLine size={16} /> {accountExport.isFetching ? "Preparing export…" : "Download my data"}
            </Button>
          </div>
        </section>
        <section className="display-settings">
          <h2>Display and comfort</h2>
          <p className="field-hint">These display preferences are saved only in this browser and will not follow you to another device.</p>
          <label className="comfort-setting">
            <span>
              <strong>Calm mode</strong>
              <small>Stops shimmer and loops.</small>
            </span>
            <input
              type="checkbox"
              checked={calm}
              onChange={e => {
                setCalm(e.target.checked);
                document.documentElement.classList.toggle(
                  "calm-mode",
                  e.target.checked
                );
              }}
            />
          </label>
          <label className="comfort-setting">
            <span>
              <strong>Larger text</strong>
              <small>Increase text size.</small>
            </span>
            <input
              type="checkbox"
              checked={large}
              onChange={e => setLarge(e.target.checked)}
            />
          </label>
        </section>
      </div>
    </>
  );
}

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

function EmptyState({
  title,
  text,
  action,
  onAction,
}: {
  title: string;
  text: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Bookmark size={24} />
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
      <Button onClick={onAction}>{action}</Button>
    </div>
  );
}

function Dashboard({ section }: { section: string }) {
  const [, navigate] = useLocation();
  const profile = trpc.profile.me.useQuery();
  const notifications = trpc.notifications.list.useQuery();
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
          {Boolean(notifications.data?.some((item: any) => !item.isRead)) && (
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
        navigate={navigate}
        displayName={displayName}
      />
    </>
  );
}

function WorkspacePage({
  section,
  navigate,
  displayName,
}: {
  section: string;
  navigate: (path: string) => void;
  displayName: string;
}) {
  const [path] = useLocation();
  const opportunities = trpc.opportunities.matches.useQuery(undefined, {
    enabled: section === "home",
  });
  const saved = trpc.opportunities.savedList.useQuery();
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
  const savedIds = (saved.data || []).map((item: any) => item.opportunityId);
  const toggleSave = (id: string) => {
    const current = savedIds.includes(id);
    (current ? unsave : save).mutate({ opportunityId: id });
  };
  let title = section.replace(/-/g, " ");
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
        opportunities={
          (opportunities.data?.items || []) as OpportunityApiItem[]
        }
        loading={opportunities.isLoading}
        failed={opportunities.isError}
        hasPreferences={Boolean(opportunities.data?.hasPreferences)}
        onRetry={() => void opportunities.refetch()}
      />
    );
  else if (section === "explore")
    content = <PathwaysScreen navigate={navigate} />;
  else if (section === "tracker")
    content = <TrackerScreen navigate={navigate} />;
  else if (section === "cv") content = <CvBuilderWorkspace />;
  else if (section === "letter") content = <LetterScreen />;
  else if (section === "ucas") content = <UCASScreen />;
  else if (section === "guides") content = <GuidesScreen navigate={navigate} />;
  else if (section === "mentors") content = <MentorsScreen />;
  else if (section === "alerts") content = <AlertsScreen />;
  else if (section === "profile") content = <ProfileScreen />;
  else if (section === "caseload") content = <CaseloadScreen />;
  else content = <NotFoundWorkspace navigate={navigate} />;
  const detailMatch = path.match(/^\/app\/opening\/([^/]+)/);
  if (detailMatch)
    content = (
      <OpeningDetail
        id={decodeURIComponent(detailMatch[1])}
        navigate={navigate}
      />
    );
  return (
    <div className={`workspace-grid ${section === "home" ? "home-grid" : ""}`}>
      <main id="main-content" tabIndex={-1} className="main-content">
        {header}
        {content}
      </main>
      {section === "home" && (
        <RightPanel
          savedCount={savedIds.length}
          trackedCount={tracked.data?.length ?? 0}
          progressLoading={saved.isLoading || tracked.isLoading}
          progressFailed={saved.isError || tracked.isError}
          onRetry={() => { void saved.refetch(); void tracked.refetch(); }}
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
        document.querySelector<HTMLElement>(".app-shell .main-content")?.focus();
      });
    }
  }, [path]);
  useEffect(() => {
    document.documentElement.classList.toggle(
      "calm-mode",
      readStore("e18-calm-mode", false)
    );
  }, []);
  if (path === "/")
    return (
      <>
        <Welcome />
      </>
    );
  if (path === "/start")
    return (
      <>
        <Onboarding />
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
  const section = parts[1] || "home";
  return (
    <div className="app-shell">
      <Sidebar active={section} navigate={navigate} />
      <div className="app-main">
        <Dashboard section={section} />
      </div>
      <MobileTabs active={section} navigate={navigate} />
    </div>
  );
}
