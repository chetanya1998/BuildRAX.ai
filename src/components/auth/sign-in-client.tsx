"use client";

import { Github, Mail } from "lucide-react";
import Link from "next/link";
import Script from "next/script";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LandingHeader } from "@/components/landing/landing-header";
import homeStyles from "@/components/landing/home.module.css";
import { Button } from "@/components/ui/button";
import { captureProductEvent } from "@/lib/analytics/product";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import styles from "./sign-in.module.css";

type Turnstile = { render: (element: HTMLElement, options: Record<string, string | (() => void) | ((token: string) => void)>) => string; remove: (id: string) => void; reset: (id: string) => void };
const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

export function SignInClient({ nextPath, authError, signUp }: { nextPath: string; authError?: string; signUp: boolean }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(authError === "not-configured" ? "Authentication is not configured yet." : authError === "failed" ? "That sign-in link could not be completed. Please try again." : "");
  const [ready, setReady] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const captcha = useRef<HTMLDivElement>(null);
  const widget = useRef<{ turnstile: Turnstile; id: string } | null>(null);

  useEffect(() => {
    const turnstile = (window as Window & { turnstile?: Turnstile }).turnstile;
    if (!ready || !siteKey || !turnstile || !captcha.current) return;
    const id = turnstile.render(captcha.current, {
      sitekey: siteKey,
      appearance: "interaction-only",
      callback: setCaptchaToken,
      "expired-callback": () => setCaptchaToken(""),
      "error-callback": () => { setCaptchaToken(""); setNotice("The email security check could not load. Try refreshing or continue with Google or GitHub."); },
    });
    widget.current = { turnstile, id };
    return () => { turnstile.remove(id); widget.current = null; };
  }, [ready]);

  function callbackUrl() {
    return `${location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
  }

  async function oauth(provider: "google" | "github") {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return setNotice("Sign-in is temporarily unavailable.");
    setBusy(true);
    captureProductEvent("oauth_selected");
    try {
      const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: callbackUrl() } });
      if (error) { setNotice("That provider could not sign you in. Try another method."); setBusy(false); }
    } catch { setNotice("Sign-in is temporarily unavailable. Try again."); setBusy(false); }
  }

  async function magicLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (siteKey && !captchaToken)) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return setNotice("Sign-in is temporarily unavailable.");
    setBusy(true);
    const confirmation = "If this address can continue, you’ll receive a secure link. Open it in the same browser.";
    try {
      const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: callbackUrl(), shouldCreateUser: signUp, captchaToken: captchaToken || undefined } });
      captureProductEvent("email_link_requested");
      setNotice(error?.status === 429 ? "Too many email requests. Wait a minute and try again." : error?.code === "captcha_failed" ? "Complete the security check and try again." : error && (!error.status || error.status >= 500) ? "Email sign-in is temporarily unavailable. Try another method." : confirmation);
    } catch { setNotice("Email sign-in is temporarily unavailable. Try another method."); }
    finally {
      if (widget.current) { setCaptchaToken(""); widget.current.turnstile.reset(widget.current.id); }
      setBusy(false);
    }
  }

  return <div className={homeStyles.home}>
    <a href="#main" className="skip-link">Skip to content</a>
    <LandingHeader />
    <main id="main" className={styles.page}>
    <section className={styles.card} aria-labelledby="sign-in-title">
      <h1 id="sign-in-title">{signUp ? "Create your account" : "Continue to BuildRAX"}</h1>
      <p>{signUp ? "Create a free workspace for your diagrams. No password required." : "Sign in to save diagrams, run AI generations, and pick up where you left off."}</p>
      <div className={styles.providers}><Button disabled={busy} onClick={() => void oauth("google")} variant="secondary">Continue with Google</Button><Button disabled={busy} onClick={() => void oauth("github")} variant="secondary"><Github size={15} /> Continue with GitHub</Button></div>
      <div className={styles.divider}><span />or use email<span /></div>
      <form onSubmit={magicLink}>
        <label><span>Email address</span><input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" type="email" autoComplete="email" required maxLength={254} /></label>
        {siteKey && <><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setReady(true)} onError={() => setNotice("The email security check could not load. Try refreshing or continue with Google or GitHub.")} /><div ref={captcha} /></>}
        <Button type="submit" disabled={busy || Boolean(siteKey && !captchaToken)}><Mail size={15} /> {signUp ? "Email me a signup link" : "Email me a sign-in link"}</Button>
      </form>
      {notice && <p className={styles.notice} role="status">{notice}</p>}
      <p className={styles.footnote}>{signUp ? "Already have an account?" : "New to BuildRAX?"}{" "}<Link href={`/sign-in?${signUp ? "" : "mode=signup&"}next=${encodeURIComponent(nextPath)}`}>{signUp ? "Sign in" : "Create a free account"}</Link></p>
    </section>
    </main>
  </div>;
}
