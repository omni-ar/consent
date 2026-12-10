"use client";

import {
  verifyChain,
  type ChainCheck as Result,
  type ChainedEvent,
  type PublicKeys,
} from "@consent/contracts";
import { useEffect, useRef, useState } from "react";
import { shortHash } from "../lib/fingerprint";
import { copy, type Locale } from "../lib/i18n";
import styles from "./ChainCheck.module.css";

interface Props {
  locale: Locale;
  events: readonly ChainedEvent[];
  publicKey: PublicKeys;
  purposeNames: Record<string, string>;
}

/** The entry the "test it" button edits (index 1 = entry 2). */
const TAMPER_INDEX = 1;
/** Delay between links as the check is drawn through the chain. */
const LINK_MS = 160;

/**
 * "Verify the chain" (DESIGN.md §7.3): recomputes every hash, link and
 * signature in the browser with Web Crypto, then marks each link in sequence.
 * A test button edits one entry in this page only, so anyone can watch the
 * chain break exactly there (the demo story's tamper step, journey.md §15).
 */
export function ChainCheck({ locale, events, publicKey, purposeNames }: Props) {
  const t = copy[locale];
  const [tampered, setTampered] = useState(false);
  const [result, setResult] = useState<{
    key: string;
    check: Result;
  } | null>(null);
  const [revealed, setRevealed] = useState(0);
  const [busy, setBusy] = useState(false);
  const timer = useRef(0);

  useEffect(() => () => window.clearInterval(timer.current), []);

  const shown: ChainedEvent[] = events.map((e, i) =>
    tampered && i === TAMPER_INDEX
      ? { ...e, action: e.action === "grant" ? "withdraw" : "grant" }
      : e,
  );
  // A result only counts for the exact chain it checked.
  const key = `${shown.length}:${tampered}`;
  const check = result?.key === key ? result.check : null;

  async function verify() {
    window.clearInterval(timer.current);
    setBusy(true);
    const r = await verifyChain(shown, publicKey);
    setResult({ key, check: r });
    setBusy(false);
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduce) {
      setRevealed(r.links.length);
      return;
    }
    setRevealed(0);
    let n = 0;
    timer.current = window.setInterval(() => {
      n += 1;
      setRevealed(n);
      if (n >= r.links.length) window.clearInterval(timer.current);
    }, LINK_MS);
  }

  const done = check !== null && revealed >= check.links.length;
  const unsigned = check?.links.filter(
    (l) => l.signature === "unsigned",
  ).length;

  return (
    <>
      <p className={styles.lede}>{t.chainLede}</p>

      <div className={styles.controls}>
        <button
          type="button"
          className={styles.primary}
          onClick={verify}
          disabled={busy}
        >
          {busy ? t.verifying : t.verify}
        </button>
        <button
          type="button"
          className={styles.secondary}
          aria-pressed={tampered}
          onClick={() => setTampered((v) => !v)}
          disabled={events.length <= TAMPER_INDEX}
        >
          {tampered ? t.untamper : t.tamper}
        </button>
      </div>
      {tampered ? <p className={styles.note}>{t.tamperedNote}</p> : null}

      <ol className={styles.chain}>
        {shown.map((e, i) => {
          const link = check && i < revealed ? check.links[i] : undefined;
          const afterBreak =
            check?.brokenAt != null && i > check.brokenAt && i < revealed;
          const broken =
            link &&
            (!link.hashOk || !link.linkOk || link.signature === "invalid");
          const state = !link
            ? "pending"
            : broken
              ? "broken"
              : afterBreak
                ? "after"
                : "holds";
          return (
            <li key={e.eventId} className={styles.link} data-state={state}>
              <span className={styles.node} aria-hidden="true">
                <svg viewBox="0 0 16 16">
                  {state === "holds" ? (
                    <path d="M4 8.4 6.8 11 12 5" />
                  ) : state === "broken" || state === "after" ? (
                    <path d="M5 5l6 6M11 5l-6 6" />
                  ) : null}
                </svg>
              </span>
              <span className={styles.no}>{e.seq + 1}</span>
              <span className={styles.what}>
                {purposeNames[e.purposeId] ?? e.purposeId}
                <span className={styles.action}>
                  {e.action === "grant" ? t.actionGrant : t.actionWithdraw}
                  {tampered && i === TAMPER_INDEX ? " *" : ""}
                </span>
              </span>
              <span className={styles.hash} translate="no">
                {shortHash(e.hash)}
              </span>
              <span className={styles.verdict}>
                {state === "pending"
                  ? t.notChecked
                  : state === "holds"
                    ? t.linkHolds
                    : state === "broken"
                      ? t.linkBroken
                      : t.linkAfter}
              </span>
            </li>
          );
        })}
      </ol>

      <p className={styles.result} role="status" aria-live="polite">
        {done && check
          ? check.ok
            ? t.resultOk(check.links.length, unsigned ?? 0)
            : t.resultBroken((check.brokenAt ?? 0) + 1)
          : ""}
      </p>
    </>
  );
}
