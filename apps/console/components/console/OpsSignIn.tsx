"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { LIVE, OpsError, ops } from "../../lib/ops";
import styles from "./console.module.css";

/** Operator sign-in by emailed code. Only allow-listed operators get a code. */
export function OpsSignIn() {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  if (!LIVE) {
    return (
      <p className={styles.notice}>
        No data plane is configured. Start the console with{" "}
        <code>pnpm --filter @consent/console dev:live</code> after deploying one
        locally (see docs/local-dev.md).
      </p>
    );
  }

  async function start(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = String(
      new FormData(e.currentTarget).get("email") ?? "",
    ).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
      return setError("Enter an email address like name@example.com.");
    setBusy(true);
    setError(null);
    try {
      await ops.start(value);
      setEmail(value);
      setStep("code");
    } catch (err) {
      setError(
        err instanceof OpsError && err.status === 429
          ? "Too many codes. Wait 15 minutes."
          : "We couldn’t reach your data plane. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(
      new FormData(e.currentTarget).get("code") ?? "",
    ).replace(/\s/g, "");
    setBusy(true);
    setError(null);
    try {
      await ops.verify(email, code);
      window.location.assign("/console");
    } catch {
      setError("That code didn’t work. Check it, or ask for a new one.");
      setBusy(false);
    }
  }

  return step === "email" ? (
    <form onSubmit={start} noValidate className={styles.signIn}>
      <label htmlFor="email">Work email</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        spellCheck={false}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "ops-error" : undefined}
      />
      {error ? (
        <p id="ops-error" className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={busy}>
        {busy ? "Sending…" : "Email me a code"}
      </button>
      <p className={styles.hint}>
        Only operators your organisation has listed receive a code.
      </p>
    </form>
  ) : (
    <form onSubmit={verify} noValidate className={styles.signIn}>
      <p role="status" className={styles.hint}>
        If {email} is an operator, a code is on its way. It works for 10
        minutes.
      </p>
      <label htmlFor="code">6-digit code</label>
      <input
        ref={codeRef}
        id="code"
        name="code"
        autoComplete="one-time-code"
        inputMode="numeric"
        maxLength={7}
        spellCheck={false}
        required
        className={styles.code}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "ops-error" : undefined}
      />
      {error ? (
        <p id="ops-error" className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={busy}>
        {busy ? "Checking…" : "Sign in"}
      </button>
    </form>
  );
}
