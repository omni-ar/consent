"use client";

import { useEffect, useState } from "react";
import styles from "./AnalyticsConsent.module.css";

const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? "";
const KEY = "consent.analytics";

type Choice = "granted" | "denied" | null;

function loadAnalytics() {
  if (!GA_ID || document.getElementById("ga-loader")) return;
  // Created by our own (nonce-trusted) script, so the CSP's 'strict-dynamic' allows it.
  const s = document.createElement("script");
  s.id = "ga-loader";
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  document.head.appendChild(s);
  const w = window as unknown as {
    dataLayer: unknown[];
    gtag: (...a: unknown[]) => void;
  };
  w.dataLayer = w.dataLayer || [];
  w.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer.push(arguments);
  };
  w.gtag("js", new Date());
  w.gtag("config", GA_ID, { anonymize_ip: true });
}

/**
 * Analytics only with a yes (journey.md D27, DPDP s.6): nothing loads until
 * the visitor agrees, "No" is the same size and effort as "Yes", and the
 * choice can be changed on the privacy page. Without a GA id, nothing shows.
 */
export function AnalyticsConsent() {
  const [choice, setChoice] = useState<Choice>("denied");

  useEffect(() => {
    if (!GA_ID) return;
    const saved = localStorage.getItem(KEY) as Choice;
    setChoice(saved);
    if (saved === "granted") loadAnalytics();
  }, []);

  if (!GA_ID || choice !== null) return null;

  function decide(c: "granted" | "denied") {
    localStorage.setItem(KEY, c);
    setChoice(c);
    if (c === "granted") loadAnalytics();
  }

  return (
    <section className={styles.banner} aria-labelledby="analytics-title">
      <p id="analytics-title" className={styles.title}>
        May we count visits to this site?
      </p>
      <p className={styles.body}>
        Google Analytics would tell us which pages people read. Nothing loads
        unless you say yes, and you can change your mind on the{" "}
        <a href="/privacy">privacy page</a>.
      </p>
      <div className={styles.buttons}>
        <button type="button" onClick={() => decide("granted")}>
          Yes, count my visit
        </button>
        <button type="button" onClick={() => decide("denied")}>
          No, don’t count it
        </button>
      </div>
    </section>
  );
}

/** The privacy page's way to change the choice. */
export function ResetAnalyticsChoice() {
  const [done, setDone] = useState(false);
  if (!GA_ID) return <p>This site isn’t using analytics at the moment.</p>;
  return (
    <p>
      <button
        type="button"
        className={styles.reset}
        onClick={() => {
          localStorage.removeItem(KEY);
          setDone(true);
        }}
      >
        Change my analytics choice
      </button>
      <span role="status">
        {done ? " Done: you’ll be asked again on the home page." : ""}
      </span>
    </p>
  );
}
