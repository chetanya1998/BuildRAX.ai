"use client";

import { Mail } from "lucide-react";
import Link from "next/link";
import Script from "next/script";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LandingHeader } from "@/components/landing/landing-header";
import homeStyles from "@/components/landing/home.module.css";
import { Button } from "@/components/ui/button";
import { captureProductEvent } from "@/lib/analytics/product";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import styles from "./sign-in.module.css";

type Turnstile = { render: (element: HTMLElement, options: Record<string, string | ((token: string) => void)>) => string; remove: (id: string) => void; reset: (id: string) => void };
const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const resendWait = 60;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const unavailable = "Email sign-in isn’t available right now. You can continue as a guest.";
const connectionError = "We couldn’t connect to the sign-in service. Check your connection and try again.";
const callbackNotices: Readonly<Record<string, string>> = {
  "expired-link": "This sign-in request expired or was already used. Request a fresh code below.",
  "same-browser": "This sign-in request couldn’t be completed here. Request a fresh code below.",
};

export function SignInClient({ nextPath, authError, configured }: { nextPath: string; authError?: string; configured: boolean }) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(() => authError
    ? (Object.hasOwn(callbackNotices, authError) ? callbackNotices[authError] : "Your sign-in could not be completed. Request a fresh code below.")
    : "");
  const availabilityNotice = configured ? "" : process.env.NODE_ENV === "development"
    ? "Email sign-in isn’t configured in this local preview. You can continue as a guest."
    : unavailable;
  const [ready, setReady] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaError, setCaptchaError] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [cooldownAddress, setCooldownAddress] = useState("");
  const requestOnCooldown = remaining > 0 && (sentTo || email.trim()) === cooldownAddress;
  const captcha = useRef<HTMLDivElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const widget = useRef<{ turnstile: Turnstile; id: string } | null>(null);

  useEffect(() => {
    const turnstile = (window as Window & { turnstile?: Turnstile }).turnstile;
    if (!ready || !siteKey || !turnstile || !captcha.current) return;
    const id = turnstile.render(captcha.current, {
      sitekey: siteKey,
      appearance: "interaction-only",
      callback: (token: string) => { setCaptchaError(false); setCaptchaToken(token); },
      "expired-callback": () => setCaptchaToken(""),
      "error-callback": () => { setCaptchaToken(""); setCaptchaError(true); },
    });
    widget.current = { turnstile, id };
    return () => { turnstile.remove(id); widget.current = null; };
  }, [ready]);

  useEffect(() => {
    if (!resendAt) return;
    const update = () => setRemaining(Math.max(0, Math.ceil((resendAt - Date.now()) / 1_000)));
    const timer = window.setInterval(update, 1_000);
    return () => window.clearInterval(timer);
  }, [resendAt]);

  useEffect(() => { if (sentTo) codeInput.current?.focus(); }, [sentTo]);

  async function sendCode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!configured || busy || (siteKey && !captchaToken) || requestOnCooldown) return;
    const address = sentTo || email.trim();
    if (!emailPattern.test(address)) return setNotice("Enter a valid email address.");
    setBusy(true);
    setNotice("");
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return setNotice(unavailable);
      const { error } = await supabase.auth.signInWithOtp({ email: address, options: {
        shouldCreateUser: true,
        emailRedirectTo: window.location.origin + "/auth/callback?next=" + encodeURIComponent(nextPath),
        captchaToken: captchaToken || undefined,
      } });
      if (error) {
        if (error.code === "over_email_send_rate_limit") {
          setNotice(sentTo
            ? "Email delivery has reached its limit. You can still enter the code you already received if it’s valid."
            : "Email delivery has reached its limit. You can keep working as a guest and try signing in later.");
        } else if (error.status === 429) {
          setCooldownAddress(address);
          setResendAt(Date.now() + resendWait * 1_000);
          setRemaining(resendWait);
          setNotice("Too many requests. Wait a minute before requesting another code.");
        } else if (error.code === "captcha_failed") setNotice("Complete the security check and try again.");
        else if (error.code === "email_address_not_authorized") setNotice("This BuildRAX environment can only send sign-in emails to approved addresses. You can continue as a guest.");
        else if (error.code === "otp_disabled" || error.code === "email_provider_disabled") setNotice(unavailable);
        else if (error.name === "AuthRetryableFetchError" && !error.status) setNotice(connectionError);
        else setNotice("We couldn’t send a sign-in email right now. Try again shortly.");
        return;
      }
      if (sentTo) setNotice("Use the link or code in your latest email.");
      setSentTo(address);
      setCooldownAddress(address);
      setCode("");
      setResendAt(Date.now() + resendWait * 1_000);
      setRemaining(resendWait);
      captureProductEvent("email_code_requested");
    } catch { setNotice(connectionError); }
    finally {
      if (widget.current) { setCaptchaToken(""); widget.current.turnstile.reset(widget.current.id); }
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || code.length < 6 || code.length > 10 || !sentTo) return;
    setBusy(true);
    setNotice("");
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return setNotice(unavailable);
      const { data, error } = await supabase.auth.verifyOtp({ email: sentTo, token: code, type: "email" });
      if (error || !data.session) {
        setNotice(error?.status === 429 ? "Too many attempts. Wait a minute and try again." : (error?.status ?? 0) >= 500 ? "We couldn’t verify the code right now. Try again shortly." : "That code is incorrect or expired. Try again or request a new code.");
        codeInput.current?.focus();
        return;
      }
      captureProductEvent("email_code_verified");
      window.location.assign(nextPath);
    } catch { setNotice("We couldn’t verify the code right now. Try again shortly."); }
    finally { setBusy(false); }
  }

  function changeEmail() {
    setSentTo("");
    setCode("");
    setNotice("");
    requestAnimationFrame(() => emailInput.current?.focus());
  }

  return <div className={homeStyles.home}>
    <a href="#main" className="skip-link">Skip to content</a>
    <LandingHeader />
    <main id="main" className={styles.page}>
      <section className={styles.card} aria-labelledby="sign-in-title">
        <h1 id="sign-in-title">{sentTo ? "Check your email" : "Continue to BuildRAX"}</h1>
        <p>{sentTo ? <>Open the sign-in link in this browser or enter the code sent to <strong>{sentTo}</strong>.</> : "Enter your email and we’ll email you a sign-in link or code."}</p>
        <form id="email-auth-form" onSubmit={sentTo ? verifyCode : sendCode}>
          {sentTo ? <label><span>Verification code</span><input ref={codeInput} className={styles.code} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" required /></label>
            : <label><span>Email address</span><input ref={emailInput} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" type="email" autoComplete="email" required maxLength={254} /></label>}
        </form>
        {siteKey && <><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setReady(true)} onError={() => setCaptchaError(true)} /><div ref={captcha} />{captchaError && <p className={styles.notice} role="alert">The security check couldn’t load. Refresh this page and try again.</p>}</>}
        <Button className={styles.submit} type="submit" form="email-auth-form" disabled={!configured || busy || (sentTo ? code.length < 6 || code.length > 10 : requestOnCooldown || Boolean(siteKey && !captchaToken))}><Mail size={16} aria-hidden="true" />{busy ? (sentTo ? "Working…" : "Sending…") : sentTo ? "Verify and continue" : requestOnCooldown ? `Send a code in ${remaining}s` : "Email me a sign-in link or code"}</Button>
        {(availabilityNotice || notice) && <p className={styles.notice} role="status">{availabilityNotice || notice}</p>}
        {sentTo && <div className={styles.actions}>
          <button type="button" onClick={changeEmail} disabled={busy}>Change email</button>
          <button type="button" onClick={() => void sendCode()} disabled={busy || remaining > 0 || Boolean(siteKey && !captchaToken)}>{remaining > 0 ? `Resend in ${remaining}s` : "Resend email"}</button>
        </div>}
        <p className={styles.footnote}><Link href={/^\/draft\/[^/?#]+/.test(nextPath) ? nextPath.split("?")[0] as `/draft/${string}` : "/#design"}>Continue without signing in</Link></p>
      </section>
    </main>
  </div>;
}
