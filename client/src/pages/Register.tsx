import { useState } from "react";
import { signUp } from "@/_core/auth";
import { toast } from "sonner";
import { Compass, Lock, Mail, ArrowRight, UserRound } from "lucide-react";
import { Link, useLocation } from "wouter";

export default function Register() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [, setLocation] = useLocation();
  const nextPath = new URLSearchParams(window.location.search).get("next") || "/onboarding";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const redirectTo = `${window.location.origin}/verify-email?next=${encodeURIComponent(nextPath)}`;
      const result = await signUp(email, password, { name, redirectTo });
      if (!result.ok) {
        toast.error(result.error.message || "Registration failed");
        return;
      }
      toast.success("Account created! Please check your email for verification.");
      setLocation(`/verify-email?next=${encodeURIComponent(nextPath)}`);
    } catch (error) {
      toast.error("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="register-page min-h-screen flex items-center justify-center bg-background">
      <div className="register-card rounded-xl shadow-lg w-full max-w-md p-8">
        <div className="register-header mb-6">
          <Compass size={32} className="mb-3 block mx-auto text-primary" />
          <h2 className="text-2xl font-bold text-center">Create account</h2>
          <p className="text-muted-text text-center mt-1">
            Sign up to explore careers and opportunities
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="form-group">
            <label htmlFor="register-name">Full name</label>
            <UserRound size={16} className="icon-muted mb-2" aria-hidden="true" />
            <input id="register-name" type="text" value={name} onChange={e => setName(e.target.value)} required disabled={loading} className="input-full" autoComplete="name" />
          </div>

          <div className="form-group">
            <label htmlFor="register-email">Email address</label>
            <Mail size={16} className="icon-muted mb-2" aria-hidden="true" />
            <input id="register-email" type="email" value={email} onChange={e => setEmail(e.target.value)} required disabled={loading} className="input-full" autoComplete="email" />
          </div>

          <div className="form-group">
            <label htmlFor="register-password">Password</label>
            <Lock size={16} className="icon-muted mb-2" aria-hidden="true" />
            <input id="register-password" type="password" value={password} onChange={e => setPassword(e.target.value)} required disabled={loading} className="input-full" autoComplete="new-password" minLength={8} aria-describedby="password-hint" />
            <small id="password-hint">Use at least 8 characters.</small>
          </div>

          <label className="consent-row"><input type="checkbox" required disabled={loading} /> <span>I agree to the <Link href="/support">privacy information</Link> and understand that my account details are stored to provide this service.</span></label>

          <button
            type="submit"
            disabled={loading}
            className={`button button-primary w-full ${loading ? "opacity-50 cursor-not-allowed" : ""}`}
          >
            {loading ? "Creating account..." : "Sign Up"}
          </button>
        </form>

        <div className="register-actions mt-6 text-center">
          <p className="text-muted-text text-sm">
            Already have an account?{" "}
            <Link href="/login" className="text-primary font-medium underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
