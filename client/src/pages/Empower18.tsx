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
import { useEffect, useMemo, useState } from "react";
import { signIn, signUp } from "@/_core/auth";
import { useLocation } from "wouter";

type Category = "Apprenticeship" | "University" | "Internship" | "Job" | "Graduate";
type Stage = "Saved" | "Preparing" | "Applied" | "Interview" | "Offer";
type Opening = {
  id: string;
  category: Category;
  title: string;
  employer: string;
  location: string;
  detail: string;
  closing: string;
  level: string;
  pay: string;
  description: string;
  requirements: string[];
};

const openings: Opening[] = [
  {
    id: "engineering-rugby",
    category: "Apprenticeship",
    title: "Engineering apprentice",
    employer: "Rugby precision manufacturer",
    location: "Rugby",
    detail: "Level 3 · on site",
    closing: "Sample date · check source",
    level: "Level 3, 3 years",
    pay: "From £8 an hour",
    description: "Learn to machine and assemble parts on site, with college study one day a week. A named buddy supports you through the first term.",
    requirements: ["GCSE maths at grade 4 or above", "Interest in how things are made", "Able to travel to Rugby"],
  },
  {
    id: "software-internship",
    category: "Internship",
    title: "Summer software internship",
    employer: "Leamington Spa studio",
    location: "Leamington Spa",
    detail: "8 weeks · hybrid",
    closing: "Sample date · check source",
    level: "Summer placement",
    pay: "Pay details to check",
    description: "Work with a small product team, learn how software projects are planned and tested, and share what you make at the end of the placement.",
    requirements: ["Curiosity about digital products", "Willingness to learn with a team", "Able to travel to Leamington Spa"],
  },
  {
    id: "business-admin",
    category: "Apprenticeship",
    title: "Business admin apprentice",
    employer: "Warwick council",
    location: "Warwick",
    detail: "Level 3 · supported",
    closing: "Sample date · check source",
    level: "Level 3",
    pay: "See employer details",
    description: "Build practical administration skills while supporting a local team. Training and a named contact are included in this sample role.",
    requirements: ["Interest in helping people", "Clear written communication", "Able to travel to Warwick"],
  },
  {
    id: "ucas-computer-science",
    category: "University",
    title: "Finish your UCAS personal statement",
    employer: "Your university application",
    location: "UCAS application",
    detail: "Question 1 of 3 in progress",
    closing: "Sample date · check source",
    level: "2027 entry · sample date",
    pay: "Application support",
    description: "Answer three guided questions in your own words. The UCAS character limit and date shown here are sample guidance and must be checked against UCAS before use.",
    requirements: ["Your own examples and reflections", "At least 350 characters per answer", "4,000 characters total including spaces"],
  },
  {
    id: "digital-marketing",
    category: "Apprenticeship",
    title: "Digital marketing apprentice",
    employer: "Stratford agency",
    location: "Stratford-upon-Avon",
    detail: "Level 3 · hybrid",
    closing: "Sample date · check source",
    level: "Level 3",
    pay: "Check employer details",
    description: "Support a local creative team with digital campaigns, content planning and campaign reporting while completing a Level 3 apprenticeship.",
    requirements: ["Interest in writing or design", "Comfortable learning new tools", "Able to travel to Stratford"],
  },
  {
    id: "junior-developer",
    category: "Job",
    title: "Junior web developer",
    employer: "Warwick software studio",
    location: "Coventry",
    detail: "Entry-level · sample opening",
    closing: "Sample date · check source",
    level: "Entry level",
    pay: "See employer details",
    description: "A sample entry-level opportunity to build websites alongside an experienced team. The details are illustrative, not a live vacancy.",
    requirements: ["A small portfolio or project", "Interest in learning web development", "Support available for new starters"],
  },
  {
    id: "graduate-surveyor",
    category: "Graduate",
    title: "Graduate surveyor",
    employer: "Regional built-environment team",
    location: "Birmingham",
    detail: "Opens in January · sample",
    closing: "Sample date · check source",
    level: "Graduate role",
    pay: "See employer details",
    description: "A sample graduate route in the built environment, included to demonstrate the pathway filters.",
    requirements: ["Relevant degree or expected result", "Interest in places and buildings", "Details to be confirmed"],
  },
];

const routeNames: { key: string; label: string; icon: typeof HomeIcon; count?: string }[] = [
  { key: "home", label: "Home", icon: HomeIcon },
  { key: "explore", label: "Explore", icon: Compass, count: "7" },
  { key: "tracker", label: "Tracker", icon: ClipboardList, count: "3" },
  { key: "cv", label: "Build", icon: BriefcaseBusiness },
  { key: "mentors", label: "Connect", icon: HeartHandshake, count: "3" },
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
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage can be unavailable in private browsing. */ }
  }, [key, value]);
  return [value, setValue] as const;
}

function BearMark({ small = false }: { small?: boolean }) {
  return (
    <span className={`bear-mark${small ? " bear-mark-small" : ""}`} aria-label="Empower18 bear logo">
      <img src="/empower18-bear-logo.png" alt="" aria-hidden="true" />
    </span>
  );
}

function Button({ children, variant = "primary", className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "quiet" }) {
  return <button className={`button button-${variant} ${className}`} {...props}>{children}</button>;
}

function SampleTag() { return <span className="sample-tag">Sample content</span>; }
function toastMessage(message: string) { window.dispatchEvent(new CustomEvent("empower-toast", { detail: message })); }

function ToastHost() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    const onToast = (event: Event) => {
      setMessage((event as CustomEvent<string>).detail);
      window.setTimeout(() => setMessage(""), 2400);
    };
    window.addEventListener("empower-toast", onToast);
    return () => window.removeEventListener("empower-toast", onToast);
  }, []);
  if (!message) return null;
  return <div className="toast" role="status"><span className="toast-dot" />{message}<a href="/app/tracker">View</a></div>;
}

function Welcome() {
  const [, navigate] = useLocation();
  const routes = [
    ["Apprenticeships", "Earn while you learn", "pink", "A"],
    ["University", "UCAS help and deadlines", "lilac", "U"],
    ["Internships", "Try a career first", "peach", "I"],
    ["Jobs", "Local roles, matched to you", "mint", "J"],
    ["Graduate roles", "Start your career", "pink", "G"],
  ];
  return (
    <main className="welcome-page">
      <header className="welcome-nav">
        <a className="brand-lockup" href="/" aria-label="Empower18 home"><BearMark /><span>Empower18</span></a>
        <nav aria-label="Main navigation"><a href="/app/guides">Guides</a><a href="/app/mentors">Mentors</a><button className="nav-login" onClick={() => navigate("/signin")}>Sign in</button><button className="nav-login" onClick={() => navigate("/app")}>Explore demo</button></nav>
      </header>
      <section className="welcome-hero">
        <div className="hero-copy">
          <div className="initiative-pill"><span className="initiative-dot" />Warwickshire Post-18 Skills Initiative</div>
          <h1>Find your next<br /><span>step after school.</span></h1>
          <p>Apprenticeships, university, internships, jobs and graduate roles in one place, with free help on your CV, cover letters and UCAS statement.</p>
          <div className="hero-actions"><Button onClick={() => navigate("/start")}>Get started, it's free <ArrowRight size={18} /></Button><Button variant="secondary" onClick={() => navigate("/app/explore")}>Browse pathways</Button></div>
          <div className="proof-row"><div><strong>5</strong><span>routes to explore</span></div><div><strong>Clear</strong><span>deadline tracking</span></div><div><strong>Free</strong><span>for every student</span></div></div>
        </div>
        <div className="pathway-showcase">
          <div className="showcase-heading"><span>Where are you heading?</span><span className="sample-note">Example pathways</span></div>
          {routes.map(([title, description, color, letter]) => <button key={title} className={`route-tile tile-${color}`} onClick={() => navigate("/app/explore")}><span className="route-letter">{letter}</span><span><strong>{title}</strong><small>{description}</small></span><ArrowRight size={18} /></button>)}
          <p className="sample-caption">Sample pathway labels. Browse openings without signing in.</p>
        </div>
      </section>
      <footer className="welcome-footer"><span>Free to use. Your answers stay private.</span><a href="/app/guides">Explore work experience guides</a></footer>
    </main>
  );
}

const yearGroups = ["Year 9", "Year 10", "Year 11", "Year 12", "Year 13", "Pre-university", "University", "Post-university"];
const interests = ["Apprenticeships", "University", "Internships", "Jobs", "Not sure yet"];
const situations = ["In Year 12", "In Year 13, waiting on results", "Left school", "Other"];
const skills = ["Maths", "Design", "Helping people", "Making things", "Writing", "Technology", "Working outdoors", "Problem solving"];

function Onboarding() {
  const [, navigate] = useLocation();
  const [answers, setAnswers] = useStored("e18-onboarding-v2", { name: "", age: "", yearGroup: "", school: "", interest: "", situation: "", skills: [] as string[], dream: "", postcode: "", travel: "10 miles" });
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [signupFeedback, setSignupFeedback] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const heading = ["", "Tell us about yourself", "Where do you study?", "What are you most interested in?", "Where are you right now?", "What do you enjoy?", "Where can you travel?", "Create your account"];
  const helper = ["", "Add your name and age to personalise this sample plan.", "Choose a year group from Year 9 through post-university, and add your school name.", "Pick one to start. You can explore the others at any time.", "This helps us show the right dates and next steps.", "Choose up to three. You can add a dream job too.", "So we only show roles you can reach.", "Your plan is ready. This sign-up is a mock-up; no details will be sent or saved."];
  const options = step === 3 ? interests : step === 4 ? situations : [];
  const canContinue = step === 1 ? !!answers.name.trim() && Number.isInteger(Number(answers.age)) && Number(answers.age) >= 10 && Number(answers.age) <= 100 : step === 2 ? !!answers.yearGroup && !!answers.school.trim() : step === 3 ? !!answers.interest : step === 4 ? !!answers.situation : step === 6 ? !!answers.postcode && !!answers.travel : true;
  const choose = (value: string) => {
    if (step === 3) setAnswers({ ...answers, interest: value });
    if (step === 4) setAnswers({ ...answers, situation: value });
    setError("");
  };
  const proceed = () => {
    if (step < 7 && !canContinue) {
      setError(step === 1 ? "Enter your name and age to continue." : step === 2 ? "Choose your year group and add your school name to continue." : step === 6 ? "Add a postcode district and travel distance to continue." : "Choose an option or skip for now.");
      return;
    }
    if (step < 7) { setStep(step + 1); setError(""); return; }
    navigate("/app");
  };
  const skip = () => { setError(""); if (step < 6) setStep(step + 1); else if (step === 6) setStep(7); };
  const handleMockSignup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSignupFeedback("");
    const redirectTo = `${window.location.origin}/verify-email?next=${encodeURIComponent("/onboarding")}`;
    const result = await signUp(signupEmail, signupPassword, { name: answers.name, redirectTo });
    if (!result.ok) {
      setSignupFeedback(result.error.message);
      return;
    }
    setSignupFeedback(result.data.session ? "Account created. Your plan is ready." : "Account created. Check your email to verify your account.");
    window.setTimeout(() => navigate("/verify-email?next=/onboarding"), 700);
  };
  return (
    <main className="onboarding-page">
      <header className="onboard-top"><a className="brand-lockup" href="/"><BearMark small /><span>Empower18</span></a><button className="text-button" onClick={() => navigate("/")}>Back to home</button></header>
      <div className="onboarding-card">
        <div className="progress-caption"><span>Step {step} of 7</span><span>{step < 7 ? "Quick setup" : "One last step"}</span></div>
        <div className="setup-progress" aria-label={`Step ${step} of 7`}>{[1, 2, 3, 4, 5, 6, 7].map((item) => <span key={item} className={item < step ? "done" : item === step ? "current" : "todo"} />)}</div>
        <h1>{heading[step]}</h1><p className="onboard-helper">{helper[step]}</p>
        {step === 1 && <div className="onboard-profile-fields"><label className="field-label" htmlFor="onboard-name">Name<input id="onboard-name" className="text-input" autoComplete="given-name" placeholder="Your name" value={answers.name} onChange={(event) => { setAnswers({ ...answers, name: event.target.value }); setError(""); }} /></label><label className="field-label" htmlFor="onboard-age">Age<input id="onboard-age" className="text-input" type="number" min="10" max="100" step="1" inputMode="numeric" placeholder="Your age" value={answers.age} onChange={(event) => { setAnswers({ ...answers, age: event.target.value }); setError(""); }} /></label></div>}
        {step === 2 && <div className="skill-step"><label className="field-label" htmlFor="onboard-year">Year group</label><select id="onboard-year" className="text-input" value={answers.yearGroup} onChange={(event) => { setAnswers({ ...answers, yearGroup: event.target.value }); setError(""); }}><option value="">Choose your year group</option>{yearGroups.map((year) => <option key={year} value={year}>{year}</option>)}</select><label className="field-label" htmlFor="onboard-school">School name</label><input id="onboard-school" className="text-input" autoComplete="organization" placeholder="Your school or institution" value={answers.school} onChange={(event) => { setAnswers({ ...answers, school: event.target.value }); setError(""); }} /></div>}
        {(step === 3 || step === 4) && <div className="selection-list" role="radiogroup" aria-label={heading[step]}>{options.map((item) => <button key={item} type="button" role="radio" aria-checked={(step === 3 ? answers.interest : answers.situation) === item} className={`selection-card ${(step === 3 ? answers.interest : answers.situation) === item ? "selected" : ""}`} onClick={() => choose(item)}><span className="radio-dot" />{item}</button>)}</div>}
        {step === 5 && <div className="skill-step"><div className="chip-cloud" aria-label="Choose up to three subjects or skills">{skills.map((skill) => { const selected = answers.skills.includes(skill); return <button key={skill} type="button" className={`filter-chip ${selected ? "is-selected" : ""}`} aria-pressed={selected} onClick={() => setAnswers({ ...answers, skills: selected ? answers.skills.filter((x) => x !== skill) : answers.skills.length < 3 ? [...answers.skills, skill] : answers.skills })}>{selected && <Check size={15} />}{skill}</button>; })}</div><label className="field-label" htmlFor="dream">Dream job (optional)</label><input id="dream" className="text-input" placeholder="e.g. engineer, designer, nurse" value={answers.dream} onChange={(event) => setAnswers({ ...answers, dream: event.target.value })} /></div>}
        {step === 6 && <div className="location-step"><label className="field-label" htmlFor="postcode">Postcode district</label><input id="postcode" className="text-input" placeholder="For example, CV32" value={answers.postcode} onChange={(event) => setAnswers({ ...answers, postcode: event.target.value.toUpperCase().slice(0, 4) })} /><span className="field-help">We only store the district, not your full address.</span><fieldset className="travel-options"><legend>How far can you travel?</legend>{["5 miles", "10 miles", "20 miles", "Anywhere in Warwickshire"].map((distance) => <label key={distance}><input type="radio" name="travel" checked={answers.travel === distance} onChange={() => setAnswers({ ...answers, travel: distance })} />{distance}</label>)}</fieldset></div>}
        {step === 7 && <div className="mock-signup"><div className="mock-preview-note"><ShieldCheck size={18} /><span><strong>Secure account creation.</strong> Your details are sent to Empower18 authentication.</span></div><form className="mock-auth-form" onSubmit={handleMockSignup}><label className="field-label" htmlFor="signup-email">Email address</label><input id="signup-email" className="text-input" type="email" placeholder="you@example.com" value={signupEmail} onChange={(event) => setSignupEmail(event.target.value)} autoComplete="email" required /><label className="field-label" htmlFor="signup-password">Create a password</label><input id="signup-password" className="text-input" type="password" autoComplete="new-password" placeholder="Choose a secure password" value={signupPassword} onChange={(event) => setSignupPassword(event.target.value)} required /><Button className="full-width" type="submit">Create account <ArrowRight size={17} /></Button></form>{signupFeedback && <p className="mock-feedback" role="status">{signupFeedback}</p>}<p className="mock-signin-prompt">Already have an account? <button type="button" className="inline-link" onClick={() => navigate("/signin")}>Sign in</button></p><button className="text-button account-skip" onClick={() => navigate("/app")}>Skip sign-up and explore the sample</button></div>}
        {error && <p className="form-error" role="alert"><span />{error}</p>}
        {step < 7 && <div className="onboard-actions"><Button variant="secondary" onClick={() => step === 1 ? navigate("/") : setStep(step - 1)}><ArrowLeft size={16} /> Back</Button><div><button className="text-button" onClick={skip}>Skip for now</button><Button onClick={proceed}>Continue <ArrowRight size={16} /></Button></div></div>}
      </div>
      <p className="onboard-footnote">Preview experience · Your onboarding answers stay in this browser</p>
    </main>
  );
}

function SignInMock() {
  const [, navigate] = useLocation();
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
    navigate("/app");
  };
  return <main className="auth-page"><header className="auth-top"><a className="brand-lockup" href="/" aria-label="Empower18 home"><BearMark /><span>Empower18</span></a><button className="text-button" onClick={() => navigate("/")}><ArrowLeft size={15} /> Back to home</button></header><section className="auth-card"><h1>Sign in</h1><p className="auth-intro">Pick up where you left off in the sample experience.</p><div className="mock-preview-note"><ShieldCheck size={18} /><span><strong>Secure sign-in.</strong> Use your Empower18 account credentials.</span></div><form className="mock-auth-form" onSubmit={handleSubmit}><label className="field-label" htmlFor="signin-email">Email address</label><input id="signin-email" className="text-input" type="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /><label className="field-label" htmlFor="signin-password">Password</label><input id="signin-password" className="text-input" type="password" autoComplete="current-password" placeholder="Your password" value={password} onChange={(event) => setPassword(event.target.value)} required /><Button className="full-width" type="submit" disabled={loading}>{loading ? "Signing in…" : "Sign in"} <ArrowRight size={17} /></Button></form>{feedback && <p className="mock-feedback" role="status">{feedback}</p>}<p className="mock-signin-prompt">New to Empower18? <button className="inline-link" onClick={() => navigate("/start")}>Get started</button></p></section><p className="onboard-footnote">Sample experience · No details are sent to a service</p></main>;
}

function Sidebar({ active, navigate }: { active: string; navigate: (path: string) => void }) {
  return <aside className="sidebar"><a className="sidebar-logo" href="/" aria-label="Empower18"><BearMark small /></a><nav className="sidebar-nav" aria-label="Student navigation">{routeNames.map(({ key, label, icon: Icon, count }) => <button key={key} className={`side-link ${active === key ? "active" : ""}`} aria-current={active === key ? "page" : undefined} onClick={() => navigate(`/app/${key}`)}><span className="side-icon"><Icon size={21} strokeWidth={1.8} />{count && <span className={`nav-badge ${key === "explore" || key === "tracker" ? "badge-lilac" : "badge-orange"}`}>{count}</span>}</span><span className="side-label">{label}</span></button>)}</nav><div className="sidebar-bottom"><button className="progress-orb" aria-label="Route progress 60 percent" onClick={() => navigate("/app/explore")}><span>60%</span></button><button className="avatar avatar-nav" onClick={() => navigate("/app/profile")} aria-label="Open sample profile">M</button></div></aside>;
}

function MobileTabs({ active, navigate }: { active: string; navigate: (path: string) => void }) {
  return <nav className="mobile-tabs" aria-label="Main tabs">{routeNames.map(({ key, label, icon: Icon }) => <button key={key} className={`mobile-tab ${active === key ? "active" : ""}`} aria-current={active === key ? "page" : undefined} onClick={() => navigate(`/app/${key}`)}><span><Icon size={20} /></span><small>{label}</small></button>)}</nav>;
}

function RightPanel({ savedCount, navigate }: { savedCount: number; navigate: (path: string) => void }) {
  return <aside className="right-panel"><div className="student-identity"><div className="avatar avatar-panel">M</div><div><strong>Maya Patel</strong><span>Sample student profile</span></div><button className="icon-button" onClick={() => navigate("/app/profile")} aria-label="Open profile settings"><Settings2 size={18} /></button></div><div className="streak-row"><div><span className="streak-symbol">✦</span><strong>4 day streak</strong></div><span className="xp-pill">120 XP</span></div><section className="weekly-card"><div className="panel-heading"><div><h3>Steps this week</h3><p>3 of 5 done · sample</p></div><button className="icon-button" aria-label="Weekly activity details"><CircleHelp size={16} /></button></div><div className="week-chart" role="img" aria-label="Sample weekly activity: three steps done, one today, three future days"><div className="chart-bars">{[{d:"M",h:35},{d:"T",h:58},{d:"W",h:42},{d:"T",h:76},{d:"F",h:24},{d:"S",h:20},{d:"S",h:20}].map((bar,i)=><div className="chart-day" key={`${bar.d}${i}`}><div className={`bar-pole ${i === 3 ? "today" : i < 3 ? "past" : "future"}`} style={{ "--bar-height": `${bar.h}px` } as React.CSSProperties}><span /></div><small>{bar.d}</small></div>)}</div></div></section><section className="route-progress-card"><div className="route-progress-head"><div><span className="next-label">My route</span><h3>Engineering apprentice</h3></div><span className="progress-number">60%</span></div><div className="task-progress"><span /></div><ol className="route-steps"><li className="complete"><Check size={14} />Choose a trade</li><li className="complete"><Check size={14} />Build your CV</li><li className="complete"><Check size={14} />Save 3 roles</li><li className="current"><span className="step-dot" />Check opening date <small>Sample date</small></li><li><span className="step-dot" />Interview prep</li></ol><Button className="panel-cta" onClick={() => navigate("/app/cv")}>Continue route <ArrowRight size={15} /></Button><div className="saved-count"><Bookmark size={15} />{savedCount} saved openings <span>· sample</span></div></section><a className="adviser-link" href="/app/caseload">Adviser view <ArrowRight size={14} /></a></aside>;
}

function OpeningCard({ opening, onOpen, saved, onSave }: { opening: Opening; onOpen: () => void; saved: boolean; onSave: () => void }) {
  const color = opening.category === "Internship" ? "peach" : opening.category === "University" ? "lilac" : opening.category === "Job" ? "mint" : opening.category === "Graduate" ? "lilac" : "pink";
  const urgent = opening.closing.startsWith("Closes in 2 days");
  return <article className={`opening-card pastel-${color}`}><div className="opening-card-top"><span className="category-label">{opening.category}</span><span className={`status-tag ${urgent ? "urgent" : ""}`}>{opening.closing}</span></div><button className="opening-title-button" onClick={onOpen}><h3>{opening.title}</h3></button><p className="opening-employer">{opening.employer} · {opening.location}</p><div className="opening-card-bottom"><span>{opening.detail}</span><button className={`save-button ${saved ? "saved" : ""}`} aria-pressed={saved} aria-label={`${saved ? "Remove" : "Save"} ${opening.title}`} onClick={onSave}><Bookmark size={19} fill={saved ? "currentColor" : "none"} /></button></div><span className="sample-inline">Sample opening</span></article>;
}

function HomeScreen({ navigate, savedIds, toggleSave }: { navigate:(path:string)=>void; savedIds:string[]; toggleSave:(id:string)=>void }) {
  const [filter, setFilter] = useState("All");
  const filters = ["All", "Apprenticeships", "University", "Internships", "Jobs"];
  const matched = useMemo(() => openings.slice(0,4).filter((item) => filter === "All" || item.category.toLowerCase().startsWith(filter.replace(/s$/, "").toLowerCase())), [filter]);
  return <>
    <div className="home-greeting"><div><h1>Morning, Maya.</h1><p>Your next step is close. <SampleTag /></p></div><button className="avatar avatar-mobile" onClick={() => navigate("/app/profile")} aria-label="Open sample profile">M</button></div>
    <div className="mobile-next-card"><div><span className="next-label">Next step · 10 min</span><h2>Write your cover letter</h2><span className="progress-copy">3 of 5 route steps done</span></div><div className="task-progress"><span /></div><Button onClick={() => navigate("/app/letter")}>Continue <ArrowRight size={16} /></Button></div>
    <div className="filter-row" role="tablist" aria-label="Filter openings by pathway">{filters.map((item) => <button role="tab" aria-selected={filter === item} className={`filter-chip ${filter === item ? "is-selected" : ""}`} key={item} onClick={() => setFilter(item)}>{item}</button>)}</div>
    <div className="section-header"><div><h2>Matched for you</h2><p>Sample openings near Warwickshire</p></div><button className="text-button" onClick={() => navigate("/app/explore")}>See all <ArrowRight size={15} /></button></div>
    <div className="matched-grid">{matched.length ? matched.map((item) => <OpeningCard key={item.id} opening={item} onOpen={() => navigate(`/app/opening/${item.id}`)} saved={savedIds.includes(item.id)} onSave={() => toggleSave(item.id)} />) : <EmptyState title="No sample openings in this pathway" text="Try another tab or browse all pathways." action="Browse pathways" onAction={() => navigate("/app/explore")} />}</div>
    <div className="mobile-week-card"><div className="panel-heading"><div><h3>Steps this week</h3><p>3 of 5 done · sample</p></div><span className="week-progress-pill">60%</span></div><div className="week-mini-bars">{[34,57,42,76,22,22,22].map((height,i)=><div key={i} className={`mini-bar ${i===3?"today":i<3?"past":"future"}`} style={{height}} />)}</div><div className="week-letters">M T W T F S S</div></div>
  </>;
}

function PathwaysScreen({ navigate, savedIds, toggleSave }: { navigate:(path:string)=>void; savedIds:string[]; toggleSave:(id:string)=>void }) {
  const [q, setQ] = useState(""); const [kind, setKind] = useState("All"); const [sector, setSector] = useState("Any sector"); const [closing, setClosing] = useState("Any time");
  const list = useMemo(() => openings.filter((item) => (kind === "All" || item.category === kind || (kind === "Apprenticeships" && item.category === "Apprenticeship")) && `${item.title} ${item.employer} ${item.location}`.toLowerCase().includes(q.toLowerCase()) && (sector === "Any sector" || (sector === "Engineering" ? item.id === "engineering-rugby" : sector === "Digital" ? ["software-internship", "digital-marketing", "junior-developer"].includes(item.id) : item.id === "business-admin")) && (closing === "Any time" || (closing === "Closing soon" && item.id === "engineering-rugby"))), [kind,q,sector,closing]);
  return <><div className="page-heading"><h1>Find the role.</h1><p>Sample openings across Warwickshire. <SampleTag /></p></div><label className="search-field"><Search size={19} /><span className="sr-only">Search openings</span><input value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Search roles, employers or places" /></label><div className="explore-filters"><div className="filter-row" role="tablist" aria-label="Filter by pathway">{["All","Apprenticeships","University","Internship","Job","Graduate"].map((tab)=><button key={tab} role="tab" aria-selected={kind===tab} className={`filter-chip ${kind===tab?"is-selected":""}`} onClick={()=>setKind(tab)}>{tab}</button>)}</div><label className="select-wrap"><span className="sr-only">Sector</span><select value={sector} onChange={(e)=>setSector(e.target.value)}><option>Any sector</option><option>Engineering</option><option>Digital</option><option>Business</option></select><ChevronDown size={15}/></label><label className="select-wrap"><span className="sr-only">Closing</span><select value={closing} onChange={(e)=>setClosing(e.target.value)}><option>Any time</option><option>Closing soon</option></select><ChevronDown size={15}/></label></div><div className="list-result-label">{list.length} sample openings · Example openings</div><ul className="opening-list">{list.map((item)=>{const tone=item.category==="Internship"?"peach":item.category==="University"?"lilac":item.category==="Job"?"mint":"pink";return <li key={item.id} className={`opening-row pastel-${tone}`}><span className="list-category">{item.category}</span><button className="opening-row-title" onClick={()=>navigate(`/app/opening/${item.id}`)}><strong>{item.title}</strong><span>{item.employer} · {item.location} · {item.detail}</span></button><span className={`status-tag ${item.closing.startsWith("Closes in 2 days")?"urgent":""}`}>{item.closing}</span><button className={`save-button ${savedIds.includes(item.id)?"saved":""}`} aria-label={`${savedIds.includes(item.id)?"Remove":"Save"} ${item.title}`} aria-pressed={savedIds.includes(item.id)} onClick={()=>toggleSave(item.id)}><Bookmark size={18} fill={savedIds.includes(item.id)?"currentColor":"none"}/></button></li>;})}</ul>{list.length===0&&<EmptyState title="No sample openings match those filters" text="Try a wider area or remove a filter." action="Clear filters" onAction={()=>{setQ("");setKind("All");setSector("Any sector");setClosing("Any time");}}/>}<p className="data-note"><ShieldCheck size={15}/>All openings and dates on this screen are sample content, not live vacancies.</p></>;
}

function OpeningDetail({ id, navigate, saved, onSave, onApplied }: { id:string; navigate:(path:string)=>void; saved:boolean; onSave:()=>void; onApplied:()=>void }) {
  const opening = openings.find((item)=>item.id===id) || openings[0];
  return <><div className="breadcrumb"><button className="text-button" onClick={()=>navigate("/app/explore")}><ArrowLeft size={15}/>Openings</button><span>/</span><span>{opening.category}</span></div><div className="detail-heading"><div><p className="employer-line">{opening.employer} <span className="sample-verified"><ShieldCheck size={15}/>Sample employer</span></p><h1>{opening.title}</h1><p className="detail-loc"><MapPin size={16}/>{opening.location} · Sample opening</p></div><span className={`status-tag ${opening.closing.startsWith("Closes in 2 days")?"urgent":""}`}>{opening.closing}</span></div><div className="fact-grid"><Fact label="Closing date" value="Sample date · check source" tone="pink"/><Fact label="Pay" value={opening.pay} tone="peach"/><Fact label="Level and length" value={opening.level} tone="lilac"/><Fact label="Where" value={opening.location} tone="mint"/></div><div className="detail-columns"><div className="detail-main"><section className="content-block"><h2>What you'll do</h2><p>{opening.description}</p></section><section className="content-block"><h2>What you need</h2><ul className="check-list">{opening.requirements.map((item)=><li key={item}><span className="check-circle"><Check size={14}/></span>{item}</li>)}</ul></section><section className="content-block similar-block"><h2>Similar openings</h2>{openings.filter((item)=>item.id!==opening.id).slice(0,2).map((item)=><button key={item.id} className="similar-row" onClick={()=>navigate(`/app/opening/${item.id}`)}><span><strong>{item.title}</strong><small>{item.employer} · {item.location}</small></span><span className="status-tag">{item.closing.split(" · ")[0]}</span></button>)}</section></div><aside className="detail-actions"><Button onClick={onSave}><Bookmark size={17} fill={saved?"currentColor":"none"}/>{saved?"Saved to my tracker":"Add to my tracker"}</Button><Button variant="secondary" onClick={()=>navigate("/app/cv")}>Tailor my CV</Button><Button variant="secondary" onClick={()=>navigate("/app/letter")}>Draft cover letter</Button><button className="reminder-choice" onClick={()=>toastMessage("Reminder set for this sample opening.")}><Bell size={16}/>Remind me 3 days before</button><p>Finishing your CV and cover letter for this sample role earns 40 XP.</p><Button variant="quiet" onClick={onApplied}>Mark as applied</Button></aside></div><p className="source-note">Source details are illustrative. Sample content only; check an employer's own page before applying.</p></>;
}

function Fact({ label, value, tone }: {label:string;value:string;tone:string}) { return <div className={`fact-tile pastel-${tone}`}><span>{label}</span><strong>{value}</strong></div>; }

function TrackerScreen({ savedIds, stages, setStages, navigate }: {savedIds:string[];stages:Record<string,Stage>;setStages:(x:Record<string,Stage>)=>void;navigate:(path:string)=>void}) {
  const [layout,setLayout]=useState("Board");
  const status:Stage[]=["Saved","Preparing","Applied","Interview","Offer"];
  const tracked = openings.filter((item)=>savedIds.includes(item.id));
  const ensureCards=tracked.length?tracked:openings.slice(0,4);
  return <><div className="page-heading heading-with-actions"><div><h1>Opportunity tracker</h1><p>Keep your next steps and dates together. <SampleTag /></p></div><Button variant="secondary" onClick={()=>toastMessage("Alerts settings opened.")}>Manage alerts</Button></div><div className="tracker-summary"><strong>{ensureCards.length} sample openings</strong><span>·</span><span>3 sample alerts set</span><span>·</span><span>Updated just now · sample</span><button className="button button-secondary" onClick={()=>navigate("/app/explore")}>Add opportunity <ArrowRight size={16}/></button></div><div className="tracker-switch" role="tablist" aria-label="Tracker layout">{["List","Board","Calendar"].map((item)=><button key={item} role="tab" aria-selected={layout===item} className={`filter-chip ${layout===item?"is-selected":""}`} onClick={()=>setLayout(item)}>{item}</button>)}</div>{layout==="Board"?<div className="tracker-board">{status.map((stage)=>{const cards=ensureCards.filter((item)=>(stages[item.id]||"Saved")===stage);return <section className="tracker-column" key={stage}><div className="column-heading"><h2>{stage}</h2><span>{cards.length}</span></div>{cards.map((item)=> <article className="tracker-card" key={item.id}><div className="tracker-card-top"><span className="list-category">{item.category}</span><span className="sample-mini">Sample</span></div><button className="opening-row-title" onClick={()=>navigate(`/app/opening/${item.id}`)}><strong>{item.title}</strong><span>{item.employer} · {item.location}</span></button><span className="tracker-deadline">{item.closing}</span><label className="stage-select-label">Move to <select aria-label={`Move ${item.title} to a different stage`} value={stages[item.id]||"Saved"} onChange={(e)=>setStages({...stages,[item.id]:e.target.value as Stage})}>{status.map((s)=><option key={s}>{s}</option>)}</select></label></article>)}</section>;})}</div>:layout==="List"?<ul className="opening-list tracker-list">{ensureCards.map((item)=><li key={item.id} className="opening-row pastel-lilac"><span className="list-category">{item.category}</span><button className="opening-row-title" onClick={()=>navigate(`/app/opening/${item.id}`)}><strong>{item.title}</strong><span>{item.employer} · {item.location}</span></button><span className="status-tag">{stages[item.id]||"Saved"}</span><label className="stage-select-label"><span className="sr-only">Stage</span><select value={stages[item.id]||"Saved"} onChange={(e)=>setStages({...stages,[item.id]:e.target.value as Stage})}>{status.map(s=><option key={s}>{s}</option>)}</select></label></li>)}</ul>:<div className="calendar-panel"><h2>Upcoming sample dates</h2><p>Dates here are placeholders. Verify any real deadline with its source.</p>{ensureCards.map(item=><div className="calendar-row" key={item.id}><span className="calendar-date">{item.closing.split("·")[0]}</span><strong>{item.title}</strong><span>{item.category}</span></div>)}</div>}<p className="data-note"><ShieldCheck size={15}/>Mock dates and employers are placeholders. Your saved demo state is stored in this browser.</p></>;
}

function CVScreen() {
  const [profile,setProfile]=useStored("e18-cv-profile", "Hands-on and reliable. I enjoy working out why something stopped working and fixing it properly.");
  const [experience,setExperience]=useStored("e18-cv-experience", "Weekend helper, family garage\nHelped with servicing and repairs. Talked customers through what was done.");
  const [suggestion,setSuggestion]=useState(true);
  return <><div className="page-heading heading-with-actions"><div><h1>CV builder</h1><p>Tailoring for: Engineering apprentice, Rugby · sample role</p></div><div className="heading-button-row"><Button variant="secondary" onClick={()=>window.print()}><ArrowDownToLine size={16}/>Download PDF</Button><Button onClick={()=>toastMessage("CV saved in this browser.")}>Save and continue <ArrowRight size={15}/></Button></div></div><div className="cv-layout"><div className="editor-column"><div className="editor-section-title"><h2>About you</h2><span>Sample student profile</span></div><label className="field-label" htmlFor="profile-text">Profile</label><textarea id="profile-text" className="text-area" value={profile} onChange={(e)=>setProfile(e.target.value)} rows={4}/><label className="field-label" htmlFor="experience-text">Experience</label><textarea id="experience-text" className="text-area" value={experience} onChange={(e)=>setExperience(e.target.value)} rows={5}/><div className="cv-suggestion"><div className="suggestion-title"><Sparkles size={17}/><strong>Example writing suggestion</strong><span>1 of 3</span></div>{suggestion?<><p>Add a line about the garage work: “Diagnosed and repaired faults on cars and explained the fix to customers.”</p><div className="suggestion-actions"><Button onClick={()=>{setExperience(experience+"\nDiagnosed and repaired faults on cars and explained the fix to customers.");setSuggestion(false);toastMessage("Suggestion added. Check every detail.");}}>Use this</Button><Button variant="secondary" onClick={()=>{setSuggestion(false);toastMessage("You can edit the suggestion in your own words.");}}>Edit first</Button><button className="text-button" onClick={()=>setSuggestion(false)}>Skip</button></div></>:<p>Suggestion dismissed. You can keep editing your CV above.</p>}<p className="ai-caution">AI can make mistakes. Check every fact is true before you send your CV.</p></div></div><aside className="cv-preview"><div className="preview-top"><h2>Preview</h2><span>Sample content</span></div><div className="cv-paper"><h2>Maya Patel</h2><p>Rugby · sample contact details</p><hr/><h3>Profile</h3><p>{profile}</p><h3>Experience</h3><p>{experience}</p><h3>Education</h3><strong>Rugby High School</strong><p>GCSEs including Maths and Design Technology · sample</p></div></aside></div></>;
}

function LetterScreen() {
  const [letter,setLetter]=useStored("e18-cover-letter", "Dear hiring team,\n\nI am interested in the Engineering apprentice role because I enjoy practical problem solving. In my family garage, I have helped with servicing and talked customers through the work.\n\nI would like to learn more about machining and assembly while completing my college study.\n\nThank you for considering my application.\n\nMaya Patel");
  const [tone,setTone]=useState("Friendly");
  return <><div className="page-heading heading-with-actions"><div><h1>Your cover letter</h1><p>Engineering apprentice, Rugby · sample draft</p></div><span className="status-tag">Draft</span></div><div className="letter-layout"><aside className="skills-panel"><h2>Your skills against this role</h2><ul><li><Check size={15}/>Practical repair work</li><li><Check size={15}/>Customer service</li></ul><div className="gap-note"><strong>Gap: maths evidence</strong><p>The sample employer asks for GCSE maths. Mention your grade or a time you used maths at the garage.</p></div></aside><div className="letter-editor"><div className="tone-row"><label htmlFor="tone">Tone</label><select id="tone" value={tone} onChange={(e)=>setTone(e.target.value)}><option>Friendly</option><option>Formal</option><option>Confident</option></select></div><label className="field-label" htmlFor="letter-draft">Edit your draft</label><textarea id="letter-draft" className="text-area letter-text" value={letter} onChange={(e)=>setLetter(e.target.value)}/><div className="letter-tools"><Button variant="secondary" onClick={()=>setLetter(letter.split("\n").map((line)=>line.length>90?line.slice(0,87)+"…":line).join("\n"))}>Make it shorter</Button><Button variant="secondary" onClick={()=>setTone("Friendly")}>More friendly</Button><Button onClick={()=>toastMessage("Cover letter saved in this browser.")}>Save letter <Check size={16}/></Button></div><p className="ai-caution">This is a sample draft. Check it sounds like you and every fact is true before you send it.</p></div></div></>;
}

function UCASScreen() {
  const [active,setActive]=useState(0); const [answers,setAnswers]=useStored("e18-ucas-answers", ["", "", ""]);
  const questions=["Why this course?","How have your studies helped?","What else have you done?"];
  const prompts=["Think of one moment that made you curious. What did you do next?","Which subject, project or assignment helped prepare you for this course?","What have you learned outside class, and how will it help you study?"];
  const count=answers.reduce((sum,text)=>sum+text.length,0);
  const available = Math.max(0, 4000 - (count - answers[active].length));
  return <><div className="page-heading"><h1>UCAS personal statement</h1><p>Answer three guided questions. Your words, with prompts to help.</p></div><div className="ucas-layout"><div className="question-tabs" role="tablist" aria-label="Personal statement questions">{questions.map((q,i)=><button key={q} role="tab" aria-selected={active===i} className={`question-tab ${active===i?"selected":""}`} onClick={()=>setActive(i)}><span>{i+1}</span><strong>{q}</strong><small>{answers[i].length?"In progress":"Not started"}</small></button>)}</div><section className="ucas-editor"><div className="ucas-question"><span>Question {active+1} of 3</span><h2>{questions[active]}</h2><p className="prompt-box">Prompt: {prompts[active]}</p></div><label className="sr-only" htmlFor="ucas-answer">Your answer to {questions[active]}</label><textarea id="ucas-answer" className="text-area ucas-text" value={answers[active]} maxLength={available} onChange={(e)=>setAnswers(answers.map((v,i)=>i===active?e.target.value.slice(0,available):v))} placeholder="Write in your own words…"/><div className="character-meter"><span>{count.toLocaleString()} of 4,000 characters used</span><span>Each answer needs at least 350</span></div><div className="ucas-actions"><Button variant="secondary" onClick={()=>setActive(Math.max(0,active-1))} disabled={active===0}>Previous question</Button><Button onClick={()=>active<2?setActive(active+1):toastMessage("Your statement draft is saved in this browser.")}>{active<2?"Next question":"Save draft"} <ArrowRight size={16}/></Button></div><p className="ai-caution">The AI gives feedback and questions. It does not write your statement. Your statement must be your own work. UCAS limits shown here are guidance; confirm current requirements with UCAS.</p></section></div></>;
}

const guides=[
  ["Start here","How to find a placement","Who to ask, what to say and a template message.","6 min read","lilac"],
  ["Before","What to wear and bring","A simple checklist for your first morning.","3 min read","peach"],
  ["During","Asking good questions","Show interest without feeling awkward.","4 min read","pink"],
  ["After","Turn it into CV lines","Use the CV builder to write up what you did.","5 min read","mint"],
  ["Staying safe","Your rights on placement","What is fair and who to tell if something is not.","4 min read","lilac"],
  ["Need a hand?","Talk to a mentor","Ask someone working in the job you want.","Open mentors","peach"],
];
function GuidesScreen({navigate}:{navigate:(path:string)=>void}) { const [open,setOpen]=useState("");return <><div className="page-heading"><h1>Work experience guides</h1><p>Short, practical steps for finding and getting the most from a placement.</p></div><div className="guide-grid">{guides.map(([group,title,desc,time,tone])=><article className={`guide-card pastel-${tone}`} key={title}><span className="guide-category">{group}</span><h2>{title}</h2><p>{desc}</p><div className="guide-card-bottom"><span>{time}</span><button className="round-arrow" aria-label={`Open ${title}`} onClick={()=>title==="Talk to a mentor"?navigate("/app/mentors"):setOpen(open===title?"":title)}><ArrowRight size={17}/></button></div>{open===title&&<div className="guide-expanded"><p>This sample guide suggests one manageable step, a trusted adult to ask, and a reminder to check your placement arrangements and safety contact before you start.</p><button className="text-button" onClick={()=>setOpen("")}>Close guide</button></div>}</article>)}</div></>}

function MentorsScreen() { const [mentor,setMentor]=useState("Aisha K."); const [message,setMessage]=useState("");const [sent,setSent]=useState(false);const mentors=[["AK","Aisha K.","Manufacturing engineer, Rugby"],["DJ","Daniel J.","Software developer, Leamington Spa"],["SO","Sam O.","Nurse, Warwick hospital"]];return <><div className="page-heading"><h1>Mentors</h1><p>Placeholder profiles for the sample experience. Real mentors are not connected.</p></div><div className="mentor-grid">{mentors.map(([initial,name,role])=><article className="mentor-card" key={name}><div className="mentor-avatar">{initial}</div><h2>{name}</h2><p>{role}</p><button className="button button-secondary" onClick={()=>{setMentor(name);setSent(false);}}>Request a chat <MessageCircle size={16}/></button>{mentor===name&&<div className="mentor-request"><label className="field-label" htmlFor={`mentor-${initial}`}>What would you like to know?</label><textarea id={`mentor-${initial}`} className="text-area" rows={3} value={message} onChange={(e)=>setMessage(e.target.value)} placeholder="Ask about their work or training…"/><p className="privacy-note"><ShieldCheck size={16}/>Your message goes to the programme team first. Do not share your phone number or address.</p>{sent?<p role="status" className="success-note"><Check size={16}/>Request recorded in this sample experience.</p>:<Button onClick={()=>{setSent(true);setMessage("");toastMessage("Mentor request sent to the programme team.");}} disabled={!message.trim()}>Send request <ArrowRight size={15}/></Button>}</div>}</article>)}</div><p className="data-note"><ShieldCheck size={15}/>These are placeholder mentors for the mockup. Real mentors must be vetted and messages routed through the programme team.</p></>}

function AlertsScreen() {const [settings,setSettings]=useStored("e18-alert-settings",{seven:true,three:true,day:true,matches:true,mentor:true});const rows=[["Sample engineering opening","Sample date · check source","Example"],["Sample software internship","Sample date · check source","Example"],["Sample interview reminder","Sample date · check source","Example"]];return <><div className="page-heading"><h1>Alerts</h1><p>Choose when we nudge you. You can change this any time.</p></div><div className="alerts-layout"><section className="alerts-list"><h2>Coming up <SampleTag/></h2>{rows.map(([title,date,when])=><article className="alert-row" key={title}><div className="alert-icon"><Bell size={17}/></div><div><strong>{title}</strong><span>{date} · sample date</span></div><span className="countdown-tag">{when} · sample</span></article>)}</section><section className="alert-settings"><h2>Your settings</h2><Setting checked={settings.seven} label="Remind me 7 days before" onChange={(v)=>setSettings({...settings,seven:v})}/><Setting checked={settings.three} label="Remind me 3 days before" onChange={(v)=>setSettings({...settings,three:v})}/><Setting checked={settings.day} label="Remind me on the day" onChange={(v)=>setSettings({...settings,day:v})}/><Setting checked={settings.matches} label="New matches for my pathway" onChange={(v)=>setSettings({...settings,matches:v})}/><Setting checked={settings.mentor} label="Mentor replies" onChange={(v)=>setSettings({...settings,mentor:v})}/><Button onClick={()=>toastMessage("Alert settings saved in this browser.")}>Save settings <Check size={16}/></Button></section></div><div className="alert-toast-preview"><span className="toast-dot"/>Alert set for Fri 28 Nov <button onClick={()=>toastMessage("Reminder undone.")}>Undo</button><span className="sample-mini">Sample date</span></div></>}
function Setting({checked,label,onChange}:{checked:boolean;label:string;onChange:(value:boolean)=>void}){return <label className="setting-row"><span>{label}</span><input type="checkbox" checked={checked} onChange={(e)=>onChange(e.target.checked)}/></label>}

function ProfileScreen() {const [calm,setCalm]=useStored("e18-calm-mode",false);const [large,setLarge]=useStored("e18-large-text",false);const [shareRoute,setShareRoute]=useStored("e18-adviser-sharing",true);useEffect(()=>{document.documentElement.classList.toggle("large-text",large);return()=>document.documentElement.classList.remove("large-text");},[large]);return <><div className="page-heading"><h1>Profile</h1><p>Manage your details and display settings.</p></div><div className="profile-layout"><section className="profile-card"><div className="avatar avatar-panel">M</div><div><h2>Maya Patel <span className="sample-tag">Sample account</span></h2><p>Year 13, Rugby · sample profile</p></div><div className="profile-field"><label className="field-label">Email</label><input className="text-input" value="maya@example.com · sample" readOnly /></div><div className="profile-field"><label className="field-label">Routes you follow</label><div className="chip-cloud"><span className="filter-chip is-selected">Apprenticeships</span><span className="filter-chip">University</span></div></div><p className="privacy-note"><ShieldCheck size={16}/>Your answers are private and never shared without your say. Under-18 profiles are not visible to employers.</p></section><section className="display-settings"><h2>Display and comfort</h2><label className="comfort-setting"><span><strong>Calm mode</strong><small>Stops shimmer and loops. Alerts stay quiet and simple.</small></span><input type="checkbox" checked={calm} onChange={(e)=>{setCalm(e.target.checked);document.documentElement.classList.toggle("calm-mode",e.target.checked);}}/></label><div className="calm-preview">Preview: AI loading shimmer {calm?"is off":"is on"}</div><label className="comfort-setting"><span><strong>Larger text</strong><small>Increase text size while keeping the page usable.</small></span><input type="checkbox" checked={large} onChange={(e)=>setLarge(e.target.checked)}/></label><h3>Privacy</h3><p>Choose what an adviser can see. You can change this at any time.</p><Setting checked={shareRoute} label="Share my route progress with my adviser" onChange={(value)=>{setShareRoute(value);toastMessage("Adviser sharing preference saved in this browser.");}}/></section></div></>}

function CaseloadScreen() {const rows=[["AB","Student A","Engineering apprenticeship","3 days ago","Missed Fri 14 Nov","Missed deadline"],["CD","Student B","University, computer science","16 days ago","None set","Inactive 14+ days"],["EF","Student C","Supported internship","Today","Fri 28 Nov","On track"],["GH","Student D","Level 3 digital apprenticeship","Yesterday","Mon 1 Dec","On track"],["IJ","Student E","Not sure yet","2 days ago","None set","Needs a goal"]];return <><div className="page-heading heading-with-actions"><div><h1>Caseload</h1><p>Students choose what advisers can see. <SampleTag/></p></div><button className="filter-chip is-selected">3 need attention</button></div><div className="caseload-tools"><div className="filter-row"><button className="filter-chip is-selected">All students</button><button className="filter-chip">Needs attention</button></div><button className="text-button" onClick={()=>toastMessage("Sample adviser caseload.")}>Export summary</button></div><div className="table-scroll"><table className="caseload-table"><thead><tr><th>Student</th><th>Goal</th><th>Last active</th><th>Next deadline</th><th>Status</th><th>Action</th></tr></thead><tbody>{rows.map(([initial,name,goal,last,deadline,status])=><tr key={initial}><td><span className="table-avatar">{initial}</span>{name}</td><td>{goal}</td><td>{last}</td><td>{deadline}</td><td><span className={`status-text ${status.includes("Missed")||status.includes("Inactive")?"needs-attention":""}`}>{status}</span></td><td><button className="text-button" onClick={()=>toastMessage("Add note is a sample action.")}>Add note</button></td></tr>)}</tbody></table></div><p className="data-note">Sample students for the mockup. Do not treat this data as a real caseload.</p></>}

function EmptyState({title,text,action,onAction}:{title:string;text:string;action:string;onAction:()=>void}) {return <div className="empty-state"><span className="empty-icon"><Bookmark size={24}/></span><h2>{title}</h2><p>{text}</p><Button onClick={onAction}>{action}</Button></div>}

function ErrorOfflineState() {const [offline,setOffline]=useState(false);return <section className="state-examples"><div className="state-box"><h2>Listing unavailable</h2><p>The deadline shown may be out of date. Check the employer's page before you apply.</p><Button variant="secondary" onClick={()=>toastMessage("Unable to refresh sample listing.")}>Try again</Button></div><div className={`state-box ${offline?"offline":""}`}><h2>{offline?"You're offline":"Offline state preview"}</h2><p>Your saved drafts are safe. We'll sync when you're back online.</p><Button variant="secondary" onClick={()=>setOffline(!offline)}>{offline?"Reconnect preview":"Show offline state"}</Button></div></section>}

function Dashboard({ section }: {section:string}) {const [,navigate]=useLocation();const labels:Record<string,string>={home:"Home",explore:"Explore pathways",tracker:"Tracker",cv:"CV builder",letter:"Cover letter",ucas:"UCAS statement",guides:"Guides",mentors:"Mentors",alerts:"Alerts",profile:"Profile",caseload:"Caseload"};return <><div className="workspace-topline"><span className="mobile-brand"><BearMark small/><strong>Empower18</strong></span><span className="topline-spacer"/><span className="sample-top-label">Sample experience</span><button className="icon-button top-alert" onClick={()=>navigate("/app/alerts")} aria-label="Open alerts"><Bell size={19}/><span className="alert-dot"/></button><button className="avatar avatar-top" onClick={()=>navigate("/app/profile")} aria-label="Open sample profile">M</button></div><WorkspacePage section={section} navigate={navigate}/></>}

function WorkspacePage({section,navigate}:{section:string;navigate:(path:string)=>void}) {
  const [savedIds,setSavedIds]=useStored<string[]>("e18-saved",["engineering-rugby","software-internship","business-admin"]);
  const [stages,setStages]=useStored<Record<string,Stage>>("e18-stages",{});
  const [path]=useLocation();
  const toggleSave=(id:string)=>{const saved=savedIds.includes(id);setSavedIds(saved?savedIds.filter((item)=>item!==id):[...savedIds,id]);if(!saved)setStages({...stages,[id]:"Saved"});toastMessage(saved?"Removed from your tracker.":"Saved to your tracker.");};
  let title=section.replace(/-/g," ");title=title.charAt(0).toUpperCase()+title.slice(1);
  const header=section==="home"?null:<div className="workspace-screen-title"><span>{title}</span><div className="screen-title-rule"/></div>;
  let content;
  if(section==="home")content=<HomeScreen navigate={navigate} savedIds={savedIds} toggleSave={toggleSave}/>;
  else if(section==="explore")content=<PathwaysScreen navigate={navigate} savedIds={savedIds} toggleSave={toggleSave}/>;
  else if(section==="tracker")content=<TrackerScreen savedIds={savedIds} stages={stages} setStages={setStages} navigate={navigate}/>;
  else if(section==="cv")content=<CVScreen/>;
  else if(section==="letter")content=<LetterScreen/>;
  else if(section==="ucas")content=<UCASScreen/>;
  else if(section==="guides")content=<GuidesScreen navigate={navigate}/>;
  else if(section==="mentors")content=<MentorsScreen/>;
  else if(section==="alerts")content=<AlertsScreen/>;
  else if(section==="profile")content=<ProfileScreen/>;
  else content=<ErrorOfflineState/>;
  const detailMatch=path.match(/^\/app\/opening\/([^/]+)/);
  if(detailMatch)content=<OpeningDetail id={decodeURIComponent(detailMatch[1])} navigate={navigate} saved={savedIds.includes(decodeURIComponent(detailMatch[1]))} onSave={()=>toggleSave(decodeURIComponent(detailMatch[1]))} onApplied={()=>{setStages({...stages,[decodeURIComponent(detailMatch[1])] : "Applied"});toastMessage("Application marked as sent. Check for a reply in a week.");navigate("/app/tracker");}}/>;
  if(section==="tracker"&&savedIds.length===0)content=<><div className="page-heading"><h1>Opportunity tracker</h1><p>Keep your next steps and dates together.</p></div><EmptyState title="Your tracker is empty" text="Save an opening and we'll show its deadline here." action="Explore pathways" onAction={()=>navigate("/app/explore")}/></>;
  return <div className={`workspace-grid ${section==="home"?"home-grid":""}`}><main className="main-content">{header}{content}</main>{section==="home"&&<RightPanel savedCount={savedIds.length} navigate={navigate}/>}</div>;
}

export default function Empower18() {
  const [path,navigate]=useLocation();
  useEffect(()=>{document.documentElement.classList.toggle("calm-mode",readStore("e18-calm-mode",false));},[]);
  if(path==="/")return <><Welcome/><ToastHost/></>;
  if(path==="/start")return <><Onboarding/><ToastHost/></>;
  if(path==="/signin")return <><SignInMock/><ToastHost/></>;
  if(path==="/app/caseload")return <div className="app-shell"><Sidebar active="" navigate={navigate}/><div className="app-main"><div className="workspace-topline"><span className="mobile-brand"><BearMark small/><strong>Empower18</strong></span><span className="topline-spacer"/><SampleTag/></div><main className="main-content standalone-content"><CaseloadScreen/></main></div><MobileTabs active="" navigate={navigate}/><ToastHost/></div>;
  const parts=path.split("/").filter(Boolean);const section=parts[1]||"home";
  return <div className="app-shell"><Sidebar active={section} navigate={navigate}/><div className="app-main"><Dashboard section={section}/></div><MobileTabs active={section} navigate={navigate}/><ToastHost/></div>;
}
