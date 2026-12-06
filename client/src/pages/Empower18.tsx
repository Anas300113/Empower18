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
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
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
  externalApplicationUrl?: string | null;
};

type OpportunityApiItem = {
  id: string; title: string; description: string; summary?: string | null;
  type: string; category?: string | null; route?: string | null; location?: string | null;
  district?: string | null; deliveryMethod?: string | null; requiredSkills?: string[];
  minAge?: number | null; maxAge?: number | null; educationRequirements?: string | null;
  qualificationRequirements?: string | null; compensationText?: string | null;
  applicationDeadlineAt?: string | Date | null; externalApplicationUrl?: string | null;
  canonicalUrl?: string | null; organisationName?: string | null; sourceName?: string | null;
  sourceLastChecked?: string | Date | null; verifiedAt?: string | Date | null;
};

function formatOpportunityDate(value: string | Date | null | undefined, fallback = "No closing date") {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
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
    id: item.id, category, title: item.title, employer: item.organisationName || "Organisation not supplied",
    location: item.district || item.location || "Location not supplied",
    detail: [item.route || item.type.replaceAll("_", " "), item.deliveryMethod].filter(Boolean).join(" · "),
    closing: formatOpportunityDate(item.applicationDeadlineAt), level: item.qualificationRequirements || item.route || item.type.replaceAll("_", " "),
    pay: item.compensationText || "Pay details not supplied", description: item.description || item.summary || "No description supplied.",
    requirements: [item.educationRequirements, ...(item.requiredSkills || [])].filter(Boolean) as string[], externalApplicationUrl: item.externalApplicationUrl,
  };
}

function isSavedOpportunity(saved: Array<{ opportunityId: string }> | undefined, id: string) {
  return Boolean(saved?.some(item => item.opportunityId === id));
}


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

function PathwaysScreen({ navigate }: { navigate:(path:string)=>void }) {
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [kind, setKind] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState("");
  const [district, setDistrict] = useState("");
  const [sort, setSort] = useState<"closing_soonest" | "newest" | "title">("closing_soonest");
  useEffect(() => { const timer = window.setTimeout(() => setDebouncedQ(q.trim()), 250); return () => window.clearTimeout(timer); }, [q]);
  const filters = trpc.opportunities.filters.useQuery();
  const query = trpc.opportunities.list.useQuery({ search: debouncedQ || undefined, route: (kind || undefined) as never, category: category || undefined, type: (type || undefined) as never, district: (district || undefined) as never, page: 1, pageSize: 50, sort });
  const saved = trpc.opportunities.savedList.useQuery(undefined, { enabled: Boolean(user) });
  const utils = trpc.useUtils();
  const save = trpc.opportunities.save.useMutation({ onSuccess: () => utils.opportunities.savedList.invalidate() });
  const unsave = trpc.opportunities.unsave.useMutation({ onSuccess: () => utils.opportunities.savedList.invalidate() });
  const toggleSave = (id: string) => {
    if (!user) { toast.error("Sign in to save opportunities."); return; }
    const current = isSavedOpportunity(saved.data, id);
    (current ? unsave : save).mutate({ opportunityId: id });
  };
  const list = (query.data?.items || []).map(item => toOpening(item as OpportunityApiItem));
  const clear = () => { setQ(""); setKind(""); setCategory(""); setType(""); setDistrict(""); setSort("closing_soonest"); };
  return <><div className="page-heading"><h1>Find the role.</h1><p>Published opportunities across Warwickshire. <span className="sample-tag">Live catalogue</span></p></div><label className="search-field"><Search size={19}/><span className="sr-only">Search openings</span><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search roles, employers or places" /></label><div className="explore-filters"><div className="filter-row" role="tablist" aria-label="Filter by route"><button role="tab" aria-selected={!kind} className={`filter-chip ${!kind?"is-selected":""}`} onClick={()=>setKind("")}>All routes</button>{(filters.data?.routes || []).map(item=><button key={item} role="tab" aria-selected={kind===item} className={`filter-chip ${kind===item?"is-selected":""}`} onClick={()=>setKind(item)}>{item}</button>)}</div><label className="select-wrap"><span className="sr-only">District</span><select value={district} onChange={e=>setDistrict(e.target.value)}><option value="">All Warwickshire</option>{(filters.data?.districts || []).map(item=><option key={item}>{item}</option>)}</select><ChevronDown size={15}/></label><label className="select-wrap"><span className="sr-only">Category</span><select value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{(filters.data?.categories || []).map(item=><option key={item}>{item}</option>)}</select><ChevronDown size={15}/></label><label className="select-wrap"><span className="sr-only">Sort</span><select value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="closing_soonest">Closing soonest</option><option value="newest">Newest</option><option value="title">A–Z</option></select><ChevronDown size={15}/></label></div><div className="list-result-label">{query.isLoading ? "Loading published opportunities…" : `${query.data?.total ?? 0} published opportunities`}</div>{query.isError&&<EmptyState title="We could not load opportunities" text="Try again in a moment." action="Retry" onAction={()=>query.refetch()}/>} {!query.isError&&<ul className="opening-list">{list.map(item=><li key={item.id} className={`opening-row pastel-${item.category==="Internship"?"peach":item.category==="University"?"lilac":item.category==="Job"?"mint":"pink"}`}><span className="list-category">{item.category}</span><button className="opening-row-title" onClick={()=>navigate(`/app/opening/${item.id}`)}><strong>{item.title}</strong><span>{item.employer} · {item.location} · {item.detail}</span></button><span className="status-tag">{item.closing}</span><button className={`save-button ${isSavedOpportunity(saved.data,item.id)?"saved":""}`} aria-label={`${isSavedOpportunity(saved.data,item.id)?"Remove":"Save"} ${item.title}`} aria-pressed={isSavedOpportunity(saved.data,item.id)} onClick={()=>toggleSave(item.id)}><Bookmark size={18} fill={isSavedOpportunity(saved.data,item.id)?"currentColor":"none"}/></button></li>)}</ul>}{!query.isLoading&&!query.isError&&!list.length&&<EmptyState title="No published opportunities match those filters" text="Try widening your search or clearing a filter." action="Clear filters" onAction={clear}/>}<p className="data-note"><ShieldCheck size={15}/>Live listings are published only after source verification and review.</p></>;
}

function OpeningDetail({ id, navigate }: { id:string; navigate:(path:string)=>void }) {
  const { user } = useAuth();
  const query = trpc.opportunities.getById.useQuery({ id }, { enabled: Boolean(id) });
  const saved = trpc.opportunities.isSaved.useQuery({ opportunityId: id }, { enabled: Boolean(user && id) });
  const related = trpc.opportunities.related.useQuery({ id }, { enabled: Boolean(id) });
  const utils = trpc.useUtils();
  const save = trpc.opportunities.save.useMutation({ onSuccess: () => utils.opportunities.isSaved.invalidate({ opportunityId: id }) });
  const unsave = trpc.opportunities.unsave.useMutation({ onSuccess: () => utils.opportunities.isSaved.invalidate({ opportunityId: id }) });
  const track = trpc.applications.create.useMutation({ onSuccess: () => { utils.applications.list.invalidate(); toast.success("Added to your private application tracker."); }, onError: error => toast.error(error.message) });
  if (query.isLoading) return <div className="empty-state"><Search size={28}/><h3>Loading opportunity…</h3><p>Checking the published catalogue.</p></div>;
  const raw = query.data as OpportunityApiItem | null | undefined;
  if (query.isError || !raw) return <div className="empty-state"><Search size={28}/><h3>This opportunity is no longer published.</h3><p>It may have expired, been paused or returned for review.</p><Button variant="secondary" onClick={()=>navigate("/app/explore")}>Back to opportunities</Button></div>;
  const opening = toOpening(raw); const currentSaved = Boolean(saved.data);
  const toggle = () => { if (!user) { toast.error("Sign in to save opportunities."); return; } (currentSaved ? unsave : save).mutate({ opportunityId: id }); };
  return <><div className="breadcrumb"><button className="text-button" onClick={()=>navigate("/app/explore")}><ArrowLeft size={15}/>Openings</button><span>/</span><span>{opening.category}</span></div><div className="detail-heading"><div><p className="employer-line">{opening.employer} <span className="sample-verified"><ShieldCheck size={15}/>Verified source</span></p><h1>{opening.title}</h1><p className="detail-loc"><MapPin size={16}/>{opening.location}</p></div><span className="status-tag">{opening.closing}</span></div><div className="fact-grid"><Fact label="Closing date" value={opening.closing} tone="pink"/><Fact label="Pay" value={opening.pay} tone="peach"/><Fact label="Route" value={opening.level} tone="lilac"/><Fact label="Where" value={opening.location} tone="mint"/></div><div className="detail-columns"><div className="detail-main"><section className="content-block"><h2>What you'll do</h2><p>{opening.description}</p></section><section className="content-block"><h2>What you need</h2><ul className="check-list">{(opening.requirements.length?opening.requirements:["Check the official listing for current requirements."]).map(item=><li key={item}><span className="check-circle"><Check size={14}/></span>{item}</li>)}</ul></section><section className="content-block similar-block"><h2>Similar openings</h2>{(related.data || []).map(item=>{const relatedOpening=toOpening(item as OpportunityApiItem);return <button key={relatedOpening.id} className="similar-row" onClick={()=>navigate(`/app/opening/${relatedOpening.id}`)}><span><strong>{relatedOpening.title}</strong><small>{relatedOpening.employer} · {relatedOpening.location}</small></span><span className="status-tag">{relatedOpening.closing}</span></button>})}</section></div><aside className="detail-actions"><Button onClick={toggle}><Bookmark size={17} fill={currentSaved?"currentColor":"none"}/>{currentSaved?"Saved to my tracker":"Save opportunity"}</Button><Button variant="secondary" onClick={()=>opening.externalApplicationUrl&&window.open(opening.externalApplicationUrl,"_blank","noopener,noreferrer")} disabled={!opening.externalApplicationUrl}>Open official application</Button><Button variant="secondary" onClick={()=>navigate("/app/cv")}>Tailor my CV</Button><Button variant="quiet" onClick={()=>track.mutate({ opportunityId:id })} disabled={track.isPending}>{track.isPending?"Adding…":"Add to application tracker"}</Button><p>Always review the original organisation listing before applying.</p></aside></div><p className="source-note">Source: {raw.sourceName || "Verified opportunity source"}{raw.sourceLastChecked ? ` · checked ${formatOpportunityDate(raw.sourceLastChecked)}` : ""}</p></>;
}

function Fact({ label, value, tone }: {label:string;value:string;tone:string}) { return <div className={`fact-tile pastel-${tone}`}><span>{label}</span><strong>{value}</strong></div>; }

function TrackerScreen({ navigate }: { savedIds?:string[]; stages?:Record<string,Stage>; setStages?:(x:Record<string,Stage>)=>void; navigate:(path:string)=>void }) {
  const applications = trpc.applications.list.useQuery();
  const utils = trpc.useUtils();
  const updateStage = trpc.applications.updateStage.useMutation({ onSuccess: () => { utils.applications.list.invalidate(); toast.success("Application stage updated."); }, onError: error => toast.error(error.message) });
  const stageLabels: Record<string, Stage> = { interested:"Saved", started:"Preparing", submitted:"Applied", under_review:"Applied", interview:"Interview", offer:"Offer", rejected:"Offer", withdrawn:"Saved" };
  const visualStages: Stage[]=["Saved","Preparing","Applied","Interview","Offer"];
  const items = applications.data || [];
  return <><div className="page-heading heading-with-actions"><div><h1>Opportunity tracker</h1><p>Keep your real applications and next steps together.</p></div><Button variant="secondary" onClick={()=>navigate("/app/explore")}>Add opportunity <ArrowRight size={16}/></Button></div><div className="tracker-summary"><strong>{items.length} tracked opportunities</strong><span>·</span><span>Private to your account</span><span>·</span><span>{applications.isLoading?"Loading…":"Updated just now"}</span></div><div className="tracker-switch" role="tablist" aria-label="Tracker layout"><span className="filter-chip is-selected">Board</span><span className="filter-chip">List</span></div>{applications.isLoading&&<div className="empty-state"><h3>Loading your tracker…</h3></div>}{!applications.isLoading&&!items.length&&<EmptyState title="Your tracker is empty" text="Save an opportunity or add one to start tracking your next step." action="Explore opportunities" onAction={()=>navigate("/app/explore")}/>} {!applications.isLoading&&items.length>0&&<div className="tracker-board">{visualStages.map(stage=><section className="tracker-column" key={stage}><div className="column-heading"><h2>{stage}</h2><span>{items.filter(item=>stageLabels[item.stage]===stage).length}</span></div>{items.filter(item=>stageLabels[item.stage]===stage).map(item=><article className="tracker-card" key={item.id}><div className="tracker-card-top"><span className="list-category">{item.opportunity.title}</span><span className="sample-mini">Private</span></div><button className="opening-row-title" onClick={()=>navigate(`/app/opening/${item.opportunity.id}`)}><strong>{item.opportunity.title}</strong><span>{item.opportunity.location || "Location not supplied"}</span></button><span className="tracker-deadline">{item.opportunity.applicationDeadlineAt?`Closes ${formatOpportunityDate(item.opportunity.applicationDeadlineAt)}`:"No closing date supplied"}</span><label className="stage-select-label">Move to <select aria-label={`Stage for ${item.opportunity.title}`} value={item.stage} onChange={e=>updateStage.mutate({applicationId:item.id,stage:e.target.value as never})}>{["interested","started","submitted","under_review","interview","offer","rejected","withdrawn"].map(value=><option key={value} value={value}>{value.replaceAll("_"," ")}</option>)}</select></label></article>)}</section>)}</div>}<p className="data-note"><ShieldCheck size={15}/>Application stages and records are stored in your production account.</p></>;
}

function CVScreen() {
  const documents = trpc.cv.list.useQuery();
  const utils = trpc.useUtils();
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const active = documents.data?.find((doc: any) => doc.id === selectedId) || documents.data?.[0];
  const [profile, setProfile] = useState("");
  const [experience, setExperience] = useState("");
  useEffect(() => { const content = (active as any)?.content; setProfile(content?.personalProfile || ""); setExperience((content?.experience || []).map((entry: any) => [entry.title, entry.organisation, entry.description].filter(Boolean).join(" · ")).join("\n")); }, [active?.id]);
  const create = trpc.cv.create.useMutation({ onSuccess: () => { utils.cv.list.invalidate(); toast.success("CV created."); }, onError: error => toast.error(error.message) });
  const update = trpc.cv.update.useMutation({ onSuccess: () => { utils.cv.list.invalidate(); toast.success("CV saved."); }, onError: error => toast.error(error.message) });
  const content = { personalProfile: profile, contactDetails: { fullName: "", email: "", phone: "", location: "", website: "" }, education: [], qualifications: [], skills: [], experience: experience ? [{ id: "experience-1", title: "Experience", organisation: "", startDate: "", endDate: "", description: experience }] : [], projects: [], volunteering: [], leadership: [], achievements: [], interests: [] };
  const save = () => active ? update.mutate({ id: active.id, title: active.title, template: active.template as "clean" | "classic" | "compact", content }) : create.mutate({ title: "My CV", template: "clean", content });
  return <><div className="page-heading heading-with-actions"><div><h1>CV builder</h1><p>Your saved CV documents, connected to your account.</p></div><div className="heading-button-row"><Button variant="secondary" onClick={()=>window.print()}><ArrowDownToLine size={16}/>Download PDF</Button><Button onClick={save} disabled={create.isPending||update.isPending}>{active?"Save CV":"Create CV"} <ArrowRight size={15}/></Button></div></div><div className="cv-layout"><div className="editor-column"><div className="editor-section-title"><h2>About you</h2><span>{documents.isLoading?"Loading documents…":`${documents.data?.length || 0} saved CVs`}</span></div>{documents.data?.length ? <label className="field-label">Document<select className="text-input" value={active?.id || ""} onChange={e=>setSelectedId(e.target.value)}>{documents.data.map((doc: any)=><option key={doc.id} value={doc.id}>{doc.title}</option>)}</select></label> : null}<label className="field-label" htmlFor="profile-text">Profile</label><textarea id="profile-text" className="text-area" value={profile} onChange={e=>setProfile(e.target.value)} rows={4} placeholder="Write a short profile in your own words"/><label className="field-label" htmlFor="experience-text">Experience</label><textarea id="experience-text" className="text-area" value={experience} onChange={e=>setExperience(e.target.value)} rows={7} placeholder="Add your experience, projects or volunteering"/><p className="privacy-note"><ShieldCheck size={16}/>Your CV is stored in your production account. Check every detail before sending.</p></div><aside className="cv-preview"><div className="preview-top"><h2>Preview</h2><span>{active?.title || "New CV"}</span></div><div className="cv-paper"><h2>{(active as any)?.content?.contactDetails?.fullName || "Your name"}</h2><p>{(active as any)?.content?.contactDetails?.location || "Your contact details"}</p><hr/><h3>Profile</h3><p>{profile || "Your profile will appear here."}</p><h3>Experience</h3><p>{experience || "Your experience will appear here."}</p></div></aside></div></>;
}

function LetterScreen() {
  return <><div className="page-heading"><h1>Cover letter</h1><p>This visual workspace is ready for a connected cover-letter record.</p></div><div className="empty-state"><span className="empty-icon"><Bookmark size={24}/></span><h2>Cover-letter persistence is not available</h2><p>There is no production cover-letter procedure in the current backend, so no draft is saved or presented here.</p><Button variant="secondary" onClick={()=>window.location.assign("/app/cv")}>Use your CV instead <ArrowRight size={16}/></Button></div></>;
}

function UCASScreen() {
  return <><div className="page-heading"><h1>UCAS personal statement</h1><p>Keep your application work in a supported, truthful workspace.</p></div><div className="empty-state"><span className="empty-icon"><Bookmark size={24}/></span><h2>UCAS persistence is not available</h2><p>The production backend does not currently provide a UCAS statement procedure. No sample answers are shown.</p><Button variant="secondary" onClick={()=>window.location.assign("/app/explore")}>Explore opportunities <ArrowRight size={16}/></Button></div></>;
}

function GuidesScreen({navigate}:{navigate:(path:string)=>void}) {
  const resources = trpc.resources.list.useQuery({ kind: "career" });
  return <><div className="page-heading"><h1>Work experience guides</h1><p>Official resources and practical next steps from the programme.</p></div>{resources.isLoading&&<div className="empty-state"><h3>Loading guides…</h3></div>}{!resources.isLoading&&!resources.data?.length&&<EmptyState title="No guides are published yet" text="Check back after the next content review." action="Back to home" onAction={()=>navigate("/app")}/>}<div className="guide-grid">{(resources.data || []).map((resource:any)=><article className="guide-card pastel-lilac" key={resource.id}><span className="guide-category">{resource.organisation || resource.kind}</span><h2>{resource.title}</h2><p>{resource.summary}</p><div className="guide-card-bottom"><span>{resource.reviewedAt?`Reviewed ${formatOpportunityDate(resource.reviewedAt)}`:"Official resource"}</span><a className="round-arrow" aria-label={`Open ${resource.title}`} href={resource.officialUrl || resource.sourceUrl} target="_blank" rel="noreferrer"><ArrowRight size={17}/></a></div></article>)}</div><p className="data-note"><ShieldCheck size={15}/>Official links and review information come from production resource records.</p></>;
}

function MentorsScreen() {
  const [requestType, setRequestType] = useState<"career_advice"|"group_event"|"support_referral">("career_advice");
  const [message, setMessage] = useState("");
  const request = trpc.mentoring.request.useMutation({ onSuccess: () => { setMessage(""); toast.success("Request sent to the programme team."); }, onError: error => toast.error(error.message) });
  const options=[ ["career_advice","Career advice","Ask for guidance about routes, training or work."], ["group_event","Group event","Request a supported programme event or session."], ["support_referral","Support referral","Ask the programme team for help finding the right support."] ] as const;
  return <><div className="page-heading"><h1>Connect</h1><p>Request staff-mediated support. Private contact details are not shared.</p></div><div className="mentor-grid">{options.map(([value,title,description])=><article className={`mentor-card ${requestType===value?"selected":""}`} key={value}><div className="mentor-avatar"><HeartHandshake size={24}/></div><h2>{title}</h2><p>{description}</p><button className="button button-secondary" onClick={()=>setRequestType(value)}>Choose <MessageCircle size={16}/></button></article>)}</div><section className="mentor-request"><label className="field-label" htmlFor="mentor-message">What would you like help with?</label><textarea id="mentor-message" className="text-area" rows={5} minLength={10} maxLength={3000} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Tell the programme team what you would like to know…"/><p className="privacy-note"><ShieldCheck size={16}/>Your request is reviewed by staff first. Do not include your phone number or address.</p><Button onClick={()=>request.mutate({requestType,message:message.trim()})} disabled={message.trim().length<10||request.isPending}>{request.isPending?"Sending…":"Send request"} <ArrowRight size={15}/></Button></section></>;
}

function AlertsScreen() {
  const notifications = trpc.notifications.list.useQuery();
  const preferences = trpc.notifications.preferences.useQuery();
  const utils = trpc.useUtils();
  const update = trpc.notifications.updatePreferences.useMutation({ onSuccess: () => { utils.notifications.preferences.invalidate(); toast.success("Alert settings saved."); }, onError: error => toast.error(error.message) });
  const prefs = preferences.data;
  return <><div className="page-heading"><h1>Alerts</h1><p>Choose how Empower18 keeps you up to date.</p></div><div className="alerts-layout"><section className="alerts-list"><h2>Recent notifications</h2>{notifications.isLoading&&<p>Loading notifications…</p>}{!notifications.isLoading&&!notifications.data?.length&&<p>No notifications yet.</p>}{notifications.data?.map((item:any)=><article className="alert-row" key={item.id}><div className="alert-icon"><Bell size={17}/></div><div><strong>{item.title}</strong><span>{item.content}</span></div><span className="countdown-tag">{item.isRead?"Read":"New"}</span></article>)}</section><section className="alert-settings"><h2>Your settings</h2><Setting checked={Boolean(prefs?.emailEnabled)} label="Email updates" onChange={value=>update.mutate({emailEnabled:value})}/><Setting checked={Boolean(prefs?.inAppEnabled)} label="Programme reminders" onChange={value=>update.mutate({inAppEnabled:value})}/><Setting checked={Boolean(prefs?.deadlineReminders)} label="Deadline reminders" onChange={value=>update.mutate({deadlineReminders:value})}/><Setting checked={Boolean(prefs?.newOpportunities)} label="New opportunity matches" onChange={value=>update.mutate({newOpportunities:value})}/></section></div></>;
}

function Setting({checked,label,onChange}:{checked:boolean;label:string;onChange:(value:boolean)=>void}){return <label className="setting-row"><span>{label}</span><input type="checkbox" checked={checked} onChange={(e)=>onChange(e.target.checked)}/></label>}

function ProfileScreen() {
  const profile = trpc.profile.me.useQuery();
  const update = trpc.profile.update.useMutation({ onSuccess: () => { profile.refetch(); toast.success("Profile saved."); }, onError: error => toast.error(error.message) });
  const [name, setName] = useState("");
  const [calm,setCalm]=useStored("e18-calm-mode",false); const [large,setLarge]=useStored("e18-large-text",false);
  useEffect(()=>{setName(profile.data?.profile?.displayName || "");},[profile.data?.profile?.displayName]); useEffect(()=>{document.documentElement.classList.toggle("large-text",large);return()=>document.documentElement.classList.remove("large-text");},[large]);
  const student=profile.data?.studentProfile; const routes=student?.routesOfInterest || [];
  return <><div className="page-heading"><h1>Profile</h1><p>Manage your details and display settings.</p></div><div className="profile-layout"><section className="profile-card"><div className="avatar avatar-panel">{(name||"?").slice(0,1).toUpperCase()}</div><div><h2>{name || "Your profile"} <span className="sample-tag">Production account</span></h2><p>{student?.educationLevel || "Student profile"} · {student?.district || "District not set"}</p></div><div className="profile-field"><label className="field-label" htmlFor="profile-name">Display name</label><input id="profile-name" className="text-input" value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/></div><div className="profile-field"><label className="field-label">Routes you follow</label><div className="chip-cloud">{routes.length?routes.map(route=><span className="filter-chip is-selected" key={route}>{route}</span>):<span className="field-hint">Complete onboarding to add routes.</span>}</div></div><Button onClick={()=>update.mutate({displayName:name.trim()||null})} disabled={update.isPending}>{update.isPending?"Saving…":"Save profile"}</Button><p className="privacy-note"><ShieldCheck size={16}/>Your answers are private and protected by production permissions.</p></section><section className="display-settings"><h2>Display and comfort</h2><label className="comfort-setting"><span><strong>Calm mode</strong><small>Stops shimmer and loops.</small></span><input type="checkbox" checked={calm} onChange={e=>{setCalm(e.target.checked);document.documentElement.classList.toggle("calm-mode",e.target.checked);}}/></label><label className="comfort-setting"><span><strong>Larger text</strong><small>Increase text size.</small></span><input type="checkbox" checked={large} onChange={e=>setLarge(e.target.checked)}/></label></section></div></>;
}

function CaseloadScreen() {
  return <><div className="page-heading"><h1>Caseload</h1><p>Adviser records are protected by production permissions.</p></div><div className="empty-state"><span className="empty-icon"><ShieldCheck size={24}/></span><h2>Adviser access required</h2><p>This screen does not display invented students. Sign in with an authorised adviser account to use the production caseload tools.</p><Button variant="secondary" onClick={()=>window.location.assign("/signin")}>Sign in <ArrowRight size={16}/></Button></div></>;
}

function EmptyState({title,text,action,onAction}:{title:string;text:string;action:string;onAction:()=>void}) {return <div className="empty-state"><span className="empty-icon"><Bookmark size={24}/></span><h2>{title}</h2><p>{text}</p><Button onClick={onAction}>{action}</Button></div>}

function ErrorOfflineState() {const [offline,setOffline]=useState(false);return <section className="state-examples"><div className="state-box"><h2>Listing unavailable</h2><p>The deadline shown may be out of date. Check the employer's page before you apply.</p><Button variant="secondary" onClick={()=>toastMessage("Unable to refresh sample listing.")}>Try again</Button></div><div className={`state-box ${offline?"offline":""}`}><h2>{offline?"You're offline":"Offline state preview"}</h2><p>Your saved drafts are safe. We'll sync when you're back online.</p><Button variant="secondary" onClick={()=>setOffline(!offline)}>{offline?"Reconnect preview":"Show offline state"}</Button></div></section>}

function Dashboard({ section }: {section:string}) {const [,navigate]=useLocation();const labels:Record<string,string>={home:"Home",explore:"Explore pathways",tracker:"Tracker",cv:"CV builder",letter:"Cover letter",ucas:"UCAS statement",guides:"Guides",mentors:"Mentors",alerts:"Alerts",profile:"Profile",caseload:"Caseload"};return <><div className="workspace-topline"><span className="mobile-brand"><BearMark small/><strong>Empower18</strong></span><span className="topline-spacer"/><span className="sample-top-label">Sample experience</span><button className="icon-button top-alert" onClick={()=>navigate("/app/alerts")} aria-label="Open alerts"><Bell size={19}/><span className="alert-dot"/></button><button className="avatar avatar-top" onClick={()=>navigate("/app/profile")} aria-label="Open sample profile">M</button></div><WorkspacePage section={section} navigate={navigate}/></>}

function WorkspacePage({section,navigate}:{section:string;navigate:(path:string)=>void}) {
  const [path]=useLocation();
  const savedIds:string[]=[];
  const stages:Record<string,Stage>={};
  const toggleSave=(id:string)=>{ void id; };
  let title=section.replace(/-/g," ");title=title.charAt(0).toUpperCase()+title.slice(1);
  const header=section==="home"?null:<div className="workspace-screen-title"><span>{title}</span><div className="screen-title-rule"/></div>;
  let content;
  if(section==="home")content=<HomeScreen navigate={navigate} savedIds={savedIds} toggleSave={toggleSave}/>;
  else if(section==="explore")content=<PathwaysScreen navigate={navigate}/>;
  else if(section==="tracker")content=<TrackerScreen navigate={navigate}/>;
  else if(section==="cv")content=<CVScreen/>;
  else if(section==="letter")content=<LetterScreen/>;
  else if(section==="ucas")content=<UCASScreen/>;
  else if(section==="guides")content=<GuidesScreen navigate={navigate}/>;
  else if(section==="mentors")content=<MentorsScreen/>;
  else if(section==="alerts")content=<AlertsScreen/>;
  else if(section==="profile")content=<ProfileScreen/>;
  else content=<ErrorOfflineState/>;
  const detailMatch=path.match(/^\/app\/opening\/([^/]+)/);
  if(detailMatch)content=<OpeningDetail id={decodeURIComponent(detailMatch[1])} navigate={navigate}/>;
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
