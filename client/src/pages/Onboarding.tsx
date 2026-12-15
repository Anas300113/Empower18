import { ArrowLeft, ArrowRight, Check, Compass, LockKeyhole, MapPin } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import {
  ONBOARDING_DISTRICTS,
  ONBOARDING_INTERESTS,
  ONBOARDING_ROUTES,
  type OnboardingInput,
} from "@shared/onboarding";

const steps = ["About you", "Interests", "Routes", "Review"] as const;
const defaultAnswers: OnboardingInput = {
  displayName: "",
  ageBand: "Prefer not to say",
  district: "Prefer not to say",
  interests: ["Not sure yet"],
  routesOfInterest: ["Skills & support"],
  travelDistancePreference: null,
  happyToRelocate: false,
};

export default function Onboarding() {
  const [, setLocation] = useLocation();
  const { user, loading: authLoading } = useAuth();
  const profile = trpc.profile.me.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const saveMutation = trpc.profile.onboarding.useMutation();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<OnboardingInput>(defaultAnswers);
  const [error, setError] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const prefilled = useRef(false);

  useEffect(() => {
    if (!authLoading && !user) setLocation("/login?next=%2Fonboarding");
  }, [authLoading, user, setLocation]);

  useEffect(() => {
    const savedProfile = profile.data;
    if (!savedProfile || prefilled.current) return;
    const student = savedProfile.studentProfile;
    setAnswers({
      displayName: savedProfile.profile?.displayName || user?.user_metadata?.name || "",
      ageBand: (student?.ageBand && ["16–17", "18+", "Prefer not to say"].includes(student.ageBand)
        ? student.ageBand
        : defaultAnswers.ageBand) as OnboardingInput["ageBand"],
      district: (student?.district && (ONBOARDING_DISTRICTS as readonly string[]).includes(student.district)
        ? student.district
        : defaultAnswers.district) as OnboardingInput["district"],
      interests: (student?.interests?.filter(value => (ONBOARDING_INTERESTS as readonly string[]).includes(value)) as OnboardingInput["interests"])?.length
        ? student!.interests.filter(value => (ONBOARDING_INTERESTS as readonly string[]).includes(value)) as OnboardingInput["interests"]
        : [...defaultAnswers.interests],
      travelDistancePreference: student?.travelDistancePreference as OnboardingInput["travelDistancePreference"] ?? null,
      happyToRelocate: student?.happyToRelocate ?? false,
      routesOfInterest: (student?.routesOfInterest?.filter(value => (ONBOARDING_ROUTES as readonly string[]).includes(value)) as OnboardingInput["routesOfInterest"])?.length
        ? student!.routesOfInterest.filter(value => (ONBOARDING_ROUTES as readonly string[]).includes(value)) as OnboardingInput["routesOfInterest"]
        : [...defaultAnswers.routesOfInterest],
    });
    prefilled.current = true;
  }, [profile.data, user]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  const completed = Boolean(profile.data?.studentProfile?.onboardingCompleted);
  const canContinue = useMemo(() => {
    if (step === 0) return answers.displayName.trim().length >= 2;
    if (step === 1) return answers.interests.length > 0;
    if (step === 2) return answers.routesOfInterest.length > 0;
    return true;
  }, [answers, step]);

  const setAnswer = <K extends keyof OnboardingInput>(key: K, value: OnboardingInput[K]) => {
    setAnswers(current => ({ ...current, [key]: value }));
    setError("");
  };
  const toggle = (key: "interests" | "routesOfInterest", value: string) => {
    const current = answers[key] as readonly string[];
    const next = current.includes(value)
      ? current.filter(item => item !== value)
      : [...current, value];
    setAnswer(key, next as OnboardingInput[typeof key]);
  };

  const completeOnboarding = async () => {
    setError("");
    try {
      await saveMutation.mutateAsync({ ...answers, displayName: answers.displayName.trim() });
      setLocation("/app");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We could not save your answers. Please try again.");
    }
  };

  if (authLoading || !user || profile.isLoading) {
    return <main className="onboarding-page" aria-busy="true"><p role="status">Loading your account and saved answers…</p></main>;
  }
  if (profile.isError) {
    return (
      <main className="onboarding-page">
        <section className="onboarding-card" aria-labelledby="profile-load-title">
          <h1 id="profile-load-title">We could not load your saved answers</h1>
          <p>Check your connection and try again. Your existing answers have not been changed.</p>
          <button className="button button-primary" type="button" onClick={() => void profile.refetch()}>Try again</button>
        </section>
      </main>
    );
  }

  return (
    <div className="onboarding-page">
      <header className="onboarding-header container-narrow">
        <Link href="/" className="brand-lockup"><span className="brand-mark"><Compass size={18} /></span><span><strong>Empower</strong><b>18</b></span></Link>
        <span className="onboarding-save"><LockKeyhole size={14} /> Your answers stay private</span>
      </header>
      <main id="main-content" tabIndex={-1} className="onboarding-main container-narrow">
        <div className="onboarding-progress">
          <div className="progress-line" aria-hidden="true"><span style={{ width: `${(step / (steps.length - 1)) * 100}%` }} /></div>
          <p aria-live="polite">Step {step + 1} of {steps.length}: {steps[step]}</p>
          <ol className="progress-labels" aria-label="Onboarding progress">
            {steps.map((item, index) => <li className={index <= step ? "current" : ""} key={item}><span aria-hidden="true">{index < step ? <Check size={12} /> : index + 1}</span>{item}</li>)}
          </ol>
        </div>
        <section className="onboarding-card" aria-labelledby="onboarding-heading">
          {step === 0 && <>
            <h1 id="onboarding-heading" ref={headingRef} tabIndex={-1}>Let’s start with where you are.</h1>
            <p className="onboarding-lede">You can update these details later. Only share what helps us make your workspace useful.</p>
            <label className="field-label" htmlFor="name">What should we call you? <span aria-hidden="true">*</span></label>
            <input id="name" className="text-input" autoComplete="given-name" value={answers.displayName} onChange={event => setAnswer("displayName", event.target.value)} required aria-required="true" aria-invalid={Boolean(error && answers.displayName.trim().length < 2)} aria-describedby={error ? "onboarding-error" : undefined} />
            <label className="field-label" htmlFor="age">Which age group are you in?</label>
            <select id="age" className="text-input" value={answers.ageBand} onChange={event => setAnswer("ageBand", event.target.value as OnboardingInput["ageBand"])}>{["16–17", "18+", "Prefer not to say"].map(value => <option key={value}>{value}</option>)}</select>
            <label className="field-label" htmlFor="district">Where are you based?</label>
            <div className="input-with-icon"><MapPin size={17} aria-hidden="true" /><select id="district" className="text-input" value={answers.district} onChange={event => setAnswer("district", event.target.value as OnboardingInput["district"])}>{ONBOARDING_DISTRICTS.map(value => <option key={value}>{value}</option>)}</select></div>
            <p className="field-hint">We use your area to help you explore opportunities across the UK. We do not show your postcode publicly.</p>
            <label className="field-label" htmlFor="travel-distance">How far would you travel?</label>
            <select id="travel-distance" className="text-input" value={answers.travelDistancePreference ?? ""} onChange={event => setAnswer("travelDistancePreference", (event.target.value || null) as OnboardingInput["travelDistancePreference"])}><option value="">No preference</option><option value="nearby">Nearby</option><option value="regional">Across my region</option><option value="anywhere">Anywhere in the UK</option></select>
            <label className="choice-chip"><input type="checkbox" checked={answers.happyToRelocate} onChange={event => setAnswer("happyToRelocate", event.target.checked)} /> I’m happy to relocate</label>
            <p className="field-hint">Explore uses these choices to order broad area groups. We do not estimate mileage or travel time.</p>
          </>}
          {step === 1 && <>
            <h1 id="onboarding-heading" ref={headingRef} tabIndex={-1}>What are you curious about?</h1>
            <p className="onboarding-lede">Choose all that interest you. “Not sure yet” is a useful answer too.</p>
            <div className="choice-grid" role="group" aria-label="Interests">
              {ONBOARDING_INTERESTS.map(item => <button type="button" aria-pressed={answers.interests.includes(item)} className={answers.interests.includes(item) ? "choice-chip selected" : "choice-chip"} key={item} onClick={() => toggle("interests", item)}>{answers.interests.includes(item) && <Check size={15} aria-hidden="true" />}{item}</button>)}
            </div>
            <p className="field-hint">Choose at least one. These answers help us personalize your starting matches.</p>
          </>}
          {step === 2 && <>
            <h1 id="onboarding-heading" ref={headingRef} tabIndex={-1}>Which routes would you like to understand?</h1>
            <p className="onboarding-lede">You do not have to choose one today. We can help you compare them.</p>
            <div className="choice-stack" role="group" aria-label="Routes to explore">
              {ONBOARDING_ROUTES.map(item => <button type="button" aria-pressed={answers.routesOfInterest.includes(item)} className={answers.routesOfInterest.includes(item) ? "route-option selected" : "route-option"} key={item} onClick={() => toggle("routesOfInterest", item)}><span className="route-check" aria-hidden="true">{answers.routesOfInterest.includes(item) ? <Check size={16} /> : null}</span><span><strong>{item}</strong><small>{item === "Apprenticeship" ? "Learn and earn with an employer." : item === "University" ? "Study a subject in more depth." : item === "T Level" ? "Technical study with an industry placement." : item === "Employment" ? "Start work and build experience as you go." : item === "Work experience" ? "Try a workplace and build practical skills." : "Find practical guidance and support."}</small></span></button>)}
            </div>
          </>}
          {step === 3 && <>
            <span className="completion-mark" aria-hidden="true"><Check size={28} /></span>
            <h1 id="onboarding-heading" ref={headingRef} tabIndex={-1}>{completed ? "Review your saved answers." : `A good place to begin, ${answers.displayName.trim()}.`}</h1>
            <p className="onboarding-lede">{completed ? "Your updated answers will replace the current onboarding preferences." : "We’ll save these preferences to your private account and show live published opportunities where available."}</p>
            <div className="summary-panel"><div><span>Based in</span><strong>{answers.district}</strong></div><div><span>Travel preference</span><strong>{answers.travelDistancePreference === "nearby" ? "Nearby" : answers.travelDistancePreference === "regional" ? "Across my region" : answers.travelDistancePreference === "anywhere" ? "Anywhere in the UK" : "No preference"}</strong></div><div><span>Relocation</span><strong>{answers.happyToRelocate ? "Open to relocating" : "Not selected"}</strong></div><div><span>Curious about</span><strong>{answers.interests.join(", ")}</strong></div><div><span>Routes to explore</span><strong>{answers.routesOfInterest.join(", ")}</strong></div></div>
            <p className="field-hint">We only show live catalogue results. If there are no matches, your workspace will say so and let you explore all published opportunities.</p>
          </>}
          {error && <p id="onboarding-error" className="form-error" role="alert">{error}</p>}
          <div className="onboarding-actions">
            {step > 0 ? <button className="button button-quiet" type="button" onClick={() => { setError(""); setStep(step - 1); }}><ArrowLeft size={16} /> Back</button> : <Link className="button button-quiet" href="/"><ArrowLeft size={16} /> Exit</Link>}
            {step < steps.length - 1 ? <button className="button button-primary" type="button" disabled={!canContinue} onClick={() => { setError(""); setStep(step + 1); }}>Continue <ArrowRight size={16} /></button> : <button className="button button-primary" type="button" disabled={saveMutation.isPending} onClick={() => void completeOnboarding()}>{saveMutation.isPending ? "Saving…" : completed ? "Save changes" : "See my starting point"} <ArrowRight size={16} /></button>}
          </div>
        </section>
      </main>
    </div>
  );
}
