import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { cloneElement, isValidElement, useEffect, useId, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { Loader2, Send } from "lucide-react";
import { safeReturnPath } from "@/lib/security-policy";

const searchSchema = z.object({
  mode: z.enum(["signin", "signup", "forgot"]).optional(),
  redirect: z.string().optional(),
  next: z.string().optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Sign in — Manipuri AI" },
      { name: "description", content: "Sign in or create a free Manipuri AI account to chat in Meiteilon and English, save your history and unlock voice mode." },
      { property: "og:title", content: "Sign in to Manipuri AI" },
      { property: "og:type", content: "website" },
      { property: "og:description", content: "Create a free account to chat in Meiteilon and English, save history and unlock voice mode." },
      { property: "og:image", content: "https://manipuriai.online/og-image.jpg?v=6" },
      { property: "og:url", content: "https://manipuriai.online/auth" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Sign in to Manipuri AI" },
      { name: "twitter:description", content: "Sign in to your Manipuri AI account to save your chats and access Pro features." },
      { name: "twitter:image", content: "https://manipuriai.online/og-image.jpg?v=6" },
    ],
    links: [{ rel: "canonical", href: "https://manipuriai.online/auth" }],
  }),
  component: AuthPage,
});

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">(search.mode ?? "signin");
  // Same-origin relative path to return to after auth (used by the OAuth consent flow).
  const nextPath = safeReturnPath(search.next);
  const goNext = () => {
    if (nextPath) window.location.replace(nextPath);
    else navigate({ to: "/chat" });
  };
  const [loading, setLoading] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [age, setAge] = useState("");
  const [remember, setRemember] = useState(true);

  useEffect(() => {
    let active = true;
    void (async () => {
      let { data } = await supabase.auth.getSession();
      if (!data.session) {
        const r = await supabase.auth.refreshSession();
        data = r.data;
      }
      if (active && data.session) {
        if (nextPath) window.location.replace(nextPath);
        else await navigate({ to: "/chat", replace: true });
      }
    })().catch(() => {}).finally(() => {
      if (active) document.documentElement.removeAttribute("data-restoring");
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, nextPath]);

  const handleGoogle = async () => {
    setLoading(true);
    const result = await lovable.auth.signInWithOAuth("google", { 
      redirect_uri: window.location.origin + "/auth" + (nextPath ? `?next=${encodeURIComponent(nextPath)}` : ""),
      extraParams: {
        access_type: 'offline',
        prompt: 'consent',
      }
    });
    if (result.error) {
      toast.error(result.error.message ?? "Google sign-in failed");
      setLoading(false);
      return;
    }
    if (result.redirected) return;
    goNext();
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Welcome back!");
    goNext();
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return toast.error("Passwords don't match");
    if (password.length < 6) return toast.error("Password must be at least 6 characters");
    const ageNum = parseInt(age, 10);
    if (!age || Number.isNaN(ageNum) || ageNum < 1 || ageNum > 120) return toast.error("Please enter a valid age");
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth${nextPath ? `?next=${encodeURIComponent(nextPath)}` : ""}`,
        data: { full_name: fullName, username, age: ageNum },
      },
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Account created! Check your email to verify.");
    setMode("signin");
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Password reset email sent.");
    setMode("signin");
  };

  return (
    <div data-public-entry="" className="min-h-screen gradient-mesh grid place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2 font-display text-xl font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground text-lg leading-none font-semibold shadow-soft" aria-hidden="true">ꯃ</span>
          Manipuri AI
        </Link>

        <Card className="p-6 shadow-soft">
          <div className="mb-6 text-center">
            <h1 className="font-display text-2xl font-bold">
              {mode === "signin" ? "Welcome back" : mode === "signup" ? "Create your account" : "Reset your password"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === "signin" ? "Sign in to continue chatting" : mode === "signup" ? "Free plan — no credit card needed" : "We'll email you a reset link"}
            </p>
          </div>

          {mode !== "forgot" && (
            <>
              <Button type="button" variant="outline" className="w-full" onClick={handleGoogle} disabled={loading}>
                <GoogleIcon /> Continue with Google
              </Button>
              <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
                <div className="h-px flex-1 bg-border" /> or <div className="h-px flex-1 bg-border" />
              </div>
            </>
          )}

          {mode === "signin" && (
            <form onSubmit={handleEmailSignIn} className="space-y-3">
              <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
              <Field label="Password"><Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
              <div className="flex items-center justify-between text-sm">
                <label className="flex items-center gap-2 text-muted-foreground">
                  <Checkbox checked={remember} onCheckedChange={(v) => setRemember(!!v)} /> Remember me
                </label>
                <button type="button" onClick={() => setMode("forgot")} className="text-primary hover:underline">Forgot?</button>
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Sign in
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                No account? <button type="button" onClick={() => setMode("signup")} className="text-primary hover:underline">Sign up</button>
              </p>
            </form>
          )}

          {mode === "signup" && (
            <form onSubmit={handleSignUp} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Full name"><Input required value={fullName} onChange={(e) => setFullName(e.target.value)} /></Field>
                <Field label="Username"><Input required value={username} onChange={(e) => setUsername(e.target.value)} /></Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Age"><Input type="number" min={1} max={120} required value={age} onChange={(e) => setAge(e.target.value)} /></Field>
                <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
              </div>
              <Field label="Password"><Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
              <Field label="Confirm password"><Input type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Create account
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                Have an account? <button type="button" onClick={() => setMode("signin")} className="text-primary hover:underline">Sign in</button>
              </p>
            </form>
          )}

          {mode === "forgot" && (
            <form onSubmit={handleForgot} className="space-y-3">
              <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Send reset link
              </Button>
              <p className="text-center text-sm">
                <button type="button" onClick={() => setMode("signin")} className="text-primary hover:underline">Back to sign in</button>
              </p>
            </form>
          )}
        </Card>

        <div className="mt-6 text-center">
          <a
            href="https://t.me/MrLeona"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow ring-2 ring-primary/40 ring-offset-2 ring-offset-background transition hover:scale-105 hover:brightness-110 animate-pulse"
          >
            <Send className="h-4 w-4" /> Contact Developer
          </a>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId();
  const child = isValidElement(children)
    ? cloneElement(children as React.ReactElement<{ id?: string }>, { id })
    : children;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</Label>
      {child}
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="mr-2 h-4 w-4" viewBox="0 0 48 48">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
    </svg>
  );
}
