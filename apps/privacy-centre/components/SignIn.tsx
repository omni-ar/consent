"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { copy, type Locale } from "../lib/i18n";
import { LiveError, live } from "../lib/live";
import { localePath } from "../lib/site";
import styles from "./SignIn.module.css";

/**
 * Sign in by emailed code (journey.md §6.3). Two steps on one page: email,
 * then the 6-digit code. Errors sit under their own field, say what to do,
 * and the same answer comes back whether or not the email is known.
 */
export function SignIn({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  const message = (e: unknown) =>
    e instanceof LiveError
      ? e.status === 429
        ? t.errTooMany
        : e.status === 401
          ? t.errCode
          : e.status === 400
            ? t.errEmail
            : t.errNetwork
      : t.errNetwork;

  async function sendCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = String(
      new FormData(e.currentTarget).get("email") ?? "",
    ).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return setError(t.errEmail);
    setBusy(true);
    setError(null);
    try {
      await live.startSignIn(value);
      setEmail(value);
      setStep("code");
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(
      new FormData(e.currentTarget).get("code") ?? "",
    ).replace(/\s/g, "");
    if (!/^\d{6}$/.test(code)) return setError(t.errCode);
    setBusy(true);
    setError(null);
    try {
      await live.verify(email, code);
      window.location.assign(localePath(locale, "/"));
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  return (
    <div className={styles.panel}>
      <h1 className={styles.title}>{t.signInTitle}</h1>
      <p className={styles.lede}>{t.signInLede}</p>

      {step === "email" ? (
        <form onSubmit={sendCode} noValidate className={styles.form}>
          <label htmlFor="email">{t.emailLabel}</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            spellCheck={false}
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "signin-error" : undefined}
          />
          {error ? (
            <p id="signin-error" className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className={styles.primary} disabled={busy}>
            {busy ? t.sending : t.sendCode}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} noValidate className={styles.form}>
          <p className={styles.sent} role="status">
            {t.codeSent(email)}
          </p>
          <label htmlFor="code">{t.codeLabel}</label>
          <input
            ref={codeRef}
            id="code"
            name="code"
            type="text"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={7}
            spellCheck={false}
            required
            className={styles.code}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "signin-error" : undefined}
          />
          {error ? (
            <p id="signin-error" className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className={styles.primary} disabled={busy}>
            {busy ? t.checking : t.verifyCode}
          </button>
          <button
            type="button"
            className={styles.link}
            onClick={() => {
              setStep("email");
              setError(null);
            }}
          >
            {t.otherEmail}
          </button>
        </form>
      )}
    </div>
  );
}
