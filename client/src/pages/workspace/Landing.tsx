import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { signIn } from "@/_core/auth";
import { trpc } from "@/lib/trpc";
import { useLocation } from "wouter";
import { formatDeadlineCountdown } from "@shared/deadlines";
import { authRedirectPath } from "@shared/redirects";
import { opportunityLocationLabel } from "@shared/location-label";
import { BearMark, Button } from "@/pages/workspace/components/controls";
import { formatOpportunityDate } from "@/pages/workspace/opportunity";

function Squiggle({
  color = "#8CB9CC",
  width = 120,
}: {
  color?: string;
  width?: number;
}) {
  return (
    <svg
      width={width}
      height={14}
      viewBox="0 0 120 14"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M2 8 Q12 2 24 8 T46 8 T68 8 T90 8 T118 8"
        stroke={color}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function HeaderDoodles() {
  return (
    <div className="header-doodles" aria-hidden="true">
      <span className="hd-sq hd-1">
        <Squiggle color="#8CB9CC" width={62} />
      </span>
      <span className="hd-star hd-2">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M12 2l2.6 7.2L22 12l-7.4 2.8L12 22l-2.6-7.2L2 12l7.4-2.8z"
            fill="#BFD8E3"
          />
        </svg>
      </span>
      <span className="hd-sq hd-3">
        <Squiggle color="#00638E" width={50} />
      </span>
      <span className="hd-dot hd-4" />
    </div>
  );
}

const ROUTE_TABS = [
  { key: "all", label: "All routes" },
  { key: "study", label: "Study" },
  { key: "work", label: "Work and earn" },
  { key: "enterprise", label: "Enterprise" },
] as const;

type RouteTabKey = (typeof ROUTE_TABS)[number]["key"];

const ROUTE_CARDS: {
  cat: RouteTabKey;
  tag: string;
  title: string;
  text: string;
  href: string;
  cta: string;
  final?: boolean;
}[] = [
  {
    cat: "work",
    tag: "[ Apprenticeship ]",
    title: "Paid training with a qualification.",
    text: "Employer listings with level, location and closing date shown up front.",
    href: "/app/explore?type=apprenticeship",
    cta: "See apprenticeships",
  },
  {
    cat: "study",
    tag: "[ University ]",
    title: "Degree routes, entry requirements included.",
    text: "Compare courses before you write a word of your statement.",
    href: "/app/explore?route=University",
    cta: "See university routes",
  },
  {
    cat: "study",
    tag: "[ T Levels and FE ]",
    title: "Technical study with placements.",
    text: "Classroom learning tied to a specific industry and employer.",
    href: "/app/explore?route=T%20Level",
    cta: "See T Levels and FE",
  },
  {
    cat: "work",
    tag: "[ Internships ]",
    title: "Work experience before you decide.",
    text: "Placements that show you what the job is actually like.",
    href: "/app/explore?type=internship",
    cta: "See internships",
  },
  {
    cat: "work",
    tag: "[ Jobs and graduate roles ]",
    title: "Entry-level work, no degree filter.",
    text: "Jobs across the UK and early-career roles with the employer named.",
    href: "/app/explore?route=Employment",
    cta: "See jobs",
  },
  {
    cat: "enterprise",
    tag: "[ your route ]",
    title: "Not sure yet?",
    text: "Read the guides, save options, and decide when the deadlines make it necessary — not before.",
    href: "/app/guides",
    cta: "Read the guides",
    final: true,
  },
];

const FAQ_ITEMS = [
  {
    q: "Is it free?",
    a: "Yes. Browsing the catalogue and guides is free without an account. Creating a workspace lets you save, track and build, also free.",
  },
  {
    q: "Does Empower18 apply for me?",
    a: "No. Empower18 never submits applications for students, and the UCAS builder never submits anything to UCAS. Every application is yours to send.",
  },
  {
    q: "Where do listings come from?",
    a: "Every published opportunity keeps its source, official URL, verification evidence, eligibility data and review information. No third-party source is enabled without explicit permission and operator approval.",
  },
  {
    q: "Who can see my CV and drafts?",
    a: "Only you. Your CV, UCAS drafts, tracker notes and saved items are private to your account, and you can export your account data at any time.",
  },
  {
    q: "Do I need to sign in to browse?",
    a: "No. Guests can browse the public catalogue and guides without signing in. Sign in when you want to save listings, track deadlines or use the builders.",
  },
  {
    q: "I have not decided on a route yet.",
    a: "Browse and save options while you decide. There is no deadline to pick a direction today, and changing your shortlist later is normal.",
  },
];

const SHOTS = [
  {
    src: "/shots/landing.jpg",
    alt: "Screenshot of the Empower18 home screen with route tiles for apprenticeships, university, internships, jobs and graduate roles",
    title: "Home",
    text: "Every route type in one list, with closing-soon listings underneath.",
  },
  {
    src: "/shots/explore.jpg",
    alt: "Screenshot of the Empower18 Explore screen with search and filters by route, area, district, category and closing date",
    title: "Explore",
    text: "Search by role, employer or place. Filter by district, including Warwickshire districts.",
  },
  {
    src: "/shots/guides.jpg",
    alt: "Screenshot of the Empower18 guides screen showing official resources from Apprenticeships.gov.uk, GOV.UK and the National Careers Service",
    title: "Guides",
    text: "Official GOV.UK and National Careers Service resources, each with a review date.",
  },
];

export function Welcome() {
  const [, navigate] = useLocation();
  const catalogue = trpc.opportunities.summary.useQuery(undefined, {
    staleTime: 60_000,
  });
  const [tab, setTab] = useState<RouteTabKey>("all");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.title =
      "Post-18 options for 16–18s: compare routes free | Empower18";
  }, []);

  const soonest = catalogue.data?.soonest ?? [];
  const go = (path: string) => {
    setMenuOpen(false);
    navigate(path);
  };

  return (
    <main className="welcome-page">
      <header className="welcome-nav">
        <HeaderDoodles />
        <a className="brand-lockup" href="/" aria-label="Empower18 home">
          <BearMark />
          <span>Empower18</span>
        </a>
        <nav aria-label="Main navigation" className="welcome-nav-links">
          <a href="#routes">Explore routes</a>
          <a href="#app-preview">See the app</a>
          <a href="/app/guides">Guides</a>
          <a href="#faq">Questions</a>
          <a href="/submit-opportunity">For employers</a>
        </nav>
        <div className="welcome-nav-actions">
          <button className="nav-login" onClick={() => go("/signin")}>
            Log in
          </button>
          <Button onClick={() => go("/app/explore")}>
            Browse verified listings
          </Button>
          <button
            className="menu-btn"
            aria-expanded={menuOpen}
            aria-controls="welcome-mobile-nav"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen(v => !v)}
          >
            <span />
            <span />
          </button>
        </div>
        {menuOpen && (
          <nav
            id="welcome-mobile-nav"
            className="welcome-mobile-nav"
            aria-label="Mobile navigation"
          >
            <a href="#routes" onClick={() => setMenuOpen(false)}>
              Explore routes
            </a>
            <a href="#app-preview" onClick={() => setMenuOpen(false)}>
              See the app
            </a>
            <a href="/app/guides">Guides</a>
            <a href="#faq" onClick={() => setMenuOpen(false)}>
              Questions
            </a>
            <a href="/submit-opportunity">For employers</a>
            <button className="nav-login" onClick={() => go("/signin")}>
              Log in
            </button>
            <Button className="full-width" onClick={() => go("/app/explore")}>
              Browse verified listings
            </Button>
          </nav>
        )}
      </header>

      {/* Hero: centred, floating shapes (Family-style, restored per user request) */}
      <section className="welcome-hero" aria-labelledby="hero-heading">
        <div className="float-el fe-bear" aria-hidden="true">
          <img src="/bear-transparent.png" alt="" />
        </div>
        <div className="float-el fe-chip fe-chip-1" aria-hidden="true">
          <span className="chip-check" /> Verified source
        </div>
        <div className="float-el fe-chip fe-chip-2" aria-hidden="true">
          <span className="chip-dot chip-blue" /> Saved · Apprenticeship
        </div>
        <div className="float-el fe-chip fe-chip-3" aria-hidden="true">
          <span className="chip-dot chip-deep" /> Tracker · Deadline Fri
        </div>
        <div className="float-el fe-circle fe-c1" aria-hidden="true" />
        <div className="float-el fe-circle fe-c2" aria-hidden="true" />
        <div className="float-el fe-circle fe-c3" aria-hidden="true" />
        <div className="float-el fe-star" aria-hidden="true" />
        <div className="float-el fe-star fe-star-2" aria-hidden="true" />
        <div className="float-el fe-heart" aria-hidden="true" />
        <div className="float-el fe-squiggle" aria-hidden="true">
          <Squiggle color="#8CB9CC" width={56} />
        </div>

        <div className="hero-inner">
          <h1
            id="hero-heading"
            className="hero-in"
            style={{ "--d": ".1s" } as React.CSSProperties}
          >
            Find your next step
            <br />
            after school.
          </h1>
          <p
            className="hero-sub hero-in"
            style={{ "--d": ".22s" } as React.CSSProperties}
          >
            Explore opportunities across the UK and plan your next step —
            university, apprenticeships, T Levels, jobs or your own business.
          </p>
          <div
            className="hero-ctas hero-in"
            style={{ "--d": ".34s" } as React.CSSProperties}
          >
            <Button onClick={() => navigate("/app/explore")}>
              Browse verified listings
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                document.getElementById("app-preview")?.scrollIntoView({
                  behavior: window.matchMedia(
                    "(prefers-reduced-motion: reduce)"
                  ).matches
                    ? "auto"
                    : "smooth",
                })
              }
            >
              See the app first
            </Button>
          </div>
          <p
            className="hero-meta hero-in"
            style={{ "--d": ".46s" } as React.CSSProperties}
          >
            University · Apprenticeships · T Levels · Jobs · Your own business
          </p>
          <p
            className="hero-assurance hero-in"
            style={{ "--d": ".58s" } as React.CSSProperties}
          >
            No sign-in to browse. No card. We never apply for you.
          </p>
          <p className="hero-live-count" aria-live="polite">
            {catalogue.isLoading
              ? "Checking verified opportunities currently available…"
              : catalogue.isError
                ? "The live catalogue count is unavailable right now."
                : `${catalogue.data?.total ?? 0} verified opportunities currently available`}
          </p>
        </div>
      </section>

      <p className="trust-line">
        Every published listing keeps its{" "}
        <strong>
          source, official URL, verification evidence, eligibility data and
          review information
        </strong>
        . No source is switched on without permission and operator approval.
      </p>

      {/* Problem / outcome */}
      <section className="section-pad" aria-labelledby="problem-heading">
        <div className="narrow-copy">
          <h2 id="problem-heading" className="section-title">
            Most 16-year-olds choose at 17 under time pressure, with half the
            routes hidden.
          </h2>
          <Squiggle color="#8CB9CC" width={120} />
          <p className="body-copy">
            Schools talk about UCAS first. Apprenticeships, T Levels,
            traineeships and entry-level jobs sit in separate websites, with
            different deadlines and different rules. Empower18 brings them into
            one catalogue so you can compare like with like — cost, location,
            entry requirements and closing dates — then save the shortlist and
            prepare in private.
          </p>
          <p className="body-copy">
            Start by browsing. Saving, tracking and building a CV or statement
            happen in your workspace, and nothing is ever submitted on your
            behalf.
          </p>
          <button
            className="link-arrow"
            onClick={() => navigate("/app/explore")}
          >
            Search the catalogue now <ArrowRight size={16} />
          </button>
        </div>
      </section>

      {/* Routes */}
      <section
        className="section-pad"
        id="routes"
        aria-labelledby="routes-heading"
      >
        <div className="section-inner">
          <h2 id="routes-heading" className="section-title">
            Five routes, filtered in one search.
          </h2>
          <p className="section-lead">
            Pick a route to see it in the live catalogue. You can change your
            mind later — saving an option costs nothing.
          </p>
          <div className="tabs" role="tablist" aria-label="Filter routes">
            {ROUTE_TABS.map(t => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                className={`tab ${tab === t.key ? "is-active" : ""}`}
                onClick={() => setTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="route-grid">
            {ROUTE_CARDS.filter(
              c => tab === "all" || c.cat === tab || c.final
            ).map(c => (
              <article
                key={c.title}
                className={`route-card ${c.final ? "route-card-final" : ""}`}
              >
                <span
                  className={`bracket-tag ${c.final ? "bracket-tag-light" : ""}`}
                >
                  {c.tag}
                </span>
                <h3>{c.title}</h3>
                <p>{c.text}</p>
                <button className="link-arrow" onClick={() => go(c.href)}>
                  {c.cta} <ArrowRight size={16} />
                </button>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Real app screenshots */}
      <section
        className="section-pad"
        id="app-preview"
        aria-labelledby="app-heading"
      >
        <div className="section-inner">
          <h2 id="app-heading" className="section-title">
            This is the actual app, not a mock-up.
          </h2>
          <p className="section-lead">
            Screenshots from the live Empower18 workspace. The catalogue, guides
            and tools below are the screens you will use.
          </p>
          <div className="shots-grid">
            {SHOTS.map(s => (
              <figure className="shot-card" key={s.title}>
                <img
                  src={s.src}
                  alt={s.alt}
                  width={893}
                  height={768}
                  loading="lazy"
                />
                <figcaption>
                  <strong>{s.title}</strong>
                  <span>{s.text}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Workspace */}
      <section
        className="section-pad split-section"
        id="workspace"
        aria-labelledby="workspace-heading"
      >
        <div className="section-inner split-grid">
          <div>
            <h2 id="workspace-heading">
              Prepare applications in a workspace nobody else can see.
            </h2>
            <p className="split-text">
              Saving a listing takes one tap. The tracker keeps your notes,
              personal dates and calendar export together. The CV builder
              produces a structured CV you can adapt per application. The UCAS
              builder holds three named drafts with autosave and the real UCAS
              limits — 350 characters minimum per answer, 4,000 across all three
              — and it never submits anything to UCAS.
            </p>
            <ul className="check-list">
              <li>
                Application tracker with private notes and .ics calendar export
              </li>
              <li>
                CV builder at /app/cv, built for apprenticeship and job
                applications
              </li>
              <li>
                UCAS statement builder at /app/ucas, three private drafts,
                autosaved
              </li>
              <li>Account data export whenever you want a copy of your data</li>
            </ul>
            <Button onClick={() => go("/register")}>
              Create your free workspace
            </Button>
            <p className="micro-note">
              Free to create. Your drafts and CV stay private to your account.
            </p>
          </div>
          <div className="workspace-card" aria-hidden="true">
            <p className="wc-head">Tracker</p>
            <div className="wc-row">
              <span>
                <strong>Saved listing</strong>
                <small>Source and deadline attached</small>
              </span>
              <span className="wc-state">Saved</span>
            </div>
            <div className="wc-row">
              <span>
                <strong>Your note</strong>
                <small>Visible only to you</small>
              </span>
              <span className="wc-state">Private</span>
            </div>
            <div className="wc-row">
              <span>
                <strong>Calendar export</strong>
                <small>.ics file for your phone or laptop</small>
              </span>
              <span className="wc-state">Ready</span>
            </div>
            <p className="wc-head">UCAS builder</p>
            <div className="wc-progress">
              <span style={{ width: "62%" }} />
            </div>
            <p className="wc-caption">
              Draft autosaved. Character counts update as you type, against the
              350 and 4,000 limits.
            </p>
          </div>
        </div>
      </section>

      {/* Guides */}
      <section
        className="section-pad"
        id="guides"
        aria-labelledby="guides-heading"
      >
        <div className="section-inner split-grid">
          <div>
            <h2 id="guides-heading">Official guidance, linked and dated.</h2>
            <p className="split-text">
              Guides point to Apprenticeships.gov.uk, GOV.UK and the National
              Careers Service, with a review date on each record so you can see
              how current it is. Start with work experience if you have not
              applied for anything yet.
            </p>
            <button className="link-arrow" onClick={() => go("/app/guides")}>
              Browse official guides <ArrowRight size={16} />
            </button>
          </div>
          <div>
            {[
              {
                title: "Apprenticeships.gov.uk: getting an apprenticeship",
                text: "Finding and applying, CV preparation, interviews and reasonable adjustments",
              },
              {
                title: "GOV.UK: Find an apprenticeship",
                text: "Search and apply for apprenticeships in England",
              },
              {
                title: "National Careers Service",
                text: "Career decisions, job profiles, skills assessment and advice",
              },
            ].map(g => (
              <button
                key={g.title}
                className="guide-row"
                onClick={() => go("/app/guides")}
              >
                <span>
                  <strong>{g.title}</strong>
                  <small>{g.text}</small>
                </span>
                <span aria-hidden="true">
                  <ArrowRight size={18} />
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Closing soon: live catalogue data */}
      <section
        className="catalogue-preview"
        aria-labelledby="closing-soon-title"
      >
        <div className="catalogue-preview-heading">
          <div>
            <h2 id="closing-soon-title">Closing soon means closing soon.</h2>
            <p>
              The live catalogue sorts by deadline. Every card keeps its source
              record, official URL and verification dates.
            </p>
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
        {!catalogue.isLoading && !catalogue.isError && soonest.length === 0 && (
          <div className="catalogue-empty">
            <strong>No verified opportunities are currently available.</strong>
            <span>
              The verified catalogue only shows listings that pass source
              checking. Check back later or browse published guides.
            </span>
            <a href="/app/guides">Browse guides</a>
          </div>
        )}
        {!catalogue.isLoading && !catalogue.isError && soonest.length > 0 && (
          <div className="catalogue-preview-grid">
            {soonest.map(item => (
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

      {/* FAQ */}
      <section className="section-pad" id="faq" aria-labelledby="faq-heading">
        <div className="section-inner faq-grid">
          <div>
            <h2 id="faq-heading" className="section-title">
              Questions students ask before signing up.
            </h2>
            <p className="split-text">
              Anything else, the guides page has official links for each route.
            </p>
            <button className="link-arrow" onClick={() => go("/app/guides")}>
              Read the guides <ArrowRight size={16} />
            </button>
          </div>
          <div className="faq-list">
            {FAQ_ITEMS.map((item, i) => {
              const open = openFaq === i;
              return (
                <div className="faq-item" key={item.q}>
                  <button
                    className="faq-q"
                    aria-expanded={open}
                    aria-controls={`faq-a-${i}`}
                    id={`faq-q-${i}`}
                    onClick={() => setOpenFaq(open ? null : i)}
                  >
                    <span className="faq-plus" aria-hidden="true">
                      +
                    </span>{" "}
                    {item.q}
                  </button>
                  {open && (
                    <div
                      className="faq-a"
                      id={`faq-a-${i}`}
                      role="region"
                      aria-labelledby={`faq-q-${i}`}
                    >
                      <p>{item.a}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="cta-band" aria-labelledby="cta-heading">
        <div className="section-inner cta-grid">
          <div>
            <h2 id="cta-heading">See what is open to you at 16, 17 and 18.</h2>
            <p>
              Search verified listings across the UK, save a shortlist, and
              prepare applications in a private workspace. Start with browsing —
              it costs nothing and takes a minute.
            </p>
            <Button onClick={() => navigate("/app/explore")}>
              Browse verified listings
            </Button>
            <p className="cta-assurance">
              No sign-in to browse · No card required · We never apply for you
            </p>
          </div>
          <div className="cta-visual" aria-hidden="true">
            <img src="/bear-transparent.png" alt="" />
          </div>
        </div>
      </section>

      <footer className="welcome-footer-grid">
        <a className="brand-lockup" href="/" aria-label="Empower18 home">
          <BearMark />
          <span>Empower18</span>
        </a>
        <nav aria-label="Students">
          <h3>Students</h3>
          <a href="#routes">Explore routes</a>
          <a href="#app-preview">See the app</a>
          <a href="/app/guides">Guides</a>
          <a href="#faq">Questions</a>
        </nav>
        <nav aria-label="Workspace">
          <h3>Workspace</h3>
          <a href="/app/cv">CV builder</a>
          <a href="/app/ucas">UCAS statement</a>
          <a href="/app/tracker">Tracker</a>
          <a href="/signin">Log in</a>
        </nav>
        <nav aria-label="Employers and providers">
          <h3>Employers</h3>
          <a href="/submit-opportunity">Submit an opportunity</a>
          <a href="/submit-opportunity">For providers</a>
        </nav>
        <p className="footer-copy">
          © 2026
          <br />
          Empower18
        </p>
        <p className="footer-note-line">
          Warwickshire Post-18 Skills Initiative · For 16–18 year olds across
          the UK · Every listing keeps its source and verification record.
        </p>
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
