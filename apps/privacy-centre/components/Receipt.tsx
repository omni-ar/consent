"use client";

import type { ChainedEvent, PublicKeys } from "@consent/contracts";
import { useEffect, useRef, useState } from "react";
import { groupedHash, shortHash } from "../lib/fingerprint";
import { copy, type Locale } from "../lib/i18n";
import { Fingerprint } from "./Fingerprint";
import styles from "./Receipt.module.css";

interface Props {
  locale: Locale;
  org: string;
  event: ChainedEvent;
  purposeName: string;
  when: { date: string; time: string };
  /** Ledger public key and algorithm, written into the saved receipt. */
  publicKey: PublicKeys;
  algorithm: string;
  /** Changes each time a new receipt should print; 0 shows it at rest. */
  printKey: number;
}

/** Ledger entries are counted from 1 for people; the serial is that, padded. */
export function serialOf(seq: number): string {
  return String(seq + 1).padStart(6, "0");
}

/** Lines the print head writes, for the ratchet's step count. */
const LINES = 16;
/** How long the blank slip takes to feed out before printing. */
const FEED_MS = 240;

/**
 * The receipt slip (DESIGN.md §7.2): a carbon-copy slip that feeds out of a
 * slot, then prints line by line from the serial down, like a thermal printer. The only paper object on the
 * page: perforated top edge, duplicate tint, grain and one shadow.
 */
export function Receipt({
  locale,
  org,
  event,
  purposeName,
  when,
  publicKey,
  algorithm,
  printKey,
}: Props) {
  const t = copy[locale];
  // The duplicate-copy header is bilingual: this page's language first.
  const other: Locale = locale === "hi" ? "en" : "hi";
  const feed = useRef<HTMLDivElement>(null);
  const printHead = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const serial = serialOf(event.seq);

  useEffect(() => {
    const el = feed.current;
    const head = printHead.current;
    if (!el || !head || printKey === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // 1. Blank paper feeds out of the slot.
    const a = el.animate(
      [{ transform: "translateY(-100%)" }, { transform: "translateY(0)" }],
      { duration: FEED_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
    // 2. The print head writes it top to bottom, one line at a time: a
    //    ratchet, not a glide. The cover is unprinted paper sliding away.
    const b = head.animate(
      [{ transform: "translateY(0)" }, { transform: "translateY(101%)" }],
      {
        duration: LINES * 48,
        delay: FEED_MS,
        easing: `steps(${LINES}, jump-end)`,
        fill: "backwards",
      },
    );
    return () => {
      a.cancel();
      b.cancel();
    };
  }, [printKey]);

  async function copyHash() {
    try {
      await navigator.clipboard.writeText(event.hash);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked; the full hash is one tap away below.
    }
  }

  function save() {
    const file = {
      receipt: event,
      purpose: purposeName,
      // One SPKI key (base64url), or a map of keyId → key after rotations.
      ledgerPublicKeys: { algorithm, keys: publicKey },
      howToCheck:
        "hash = SHA-256(bytes(prevHash) || utf8(canonical JSON of the receipt without hash and sig, keys sorted)); sig = Ed25519 over the hash bytes.",
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `consent-receipt-${serial}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const short = shortHash(event.hash);

  return (
    <div className={`${styles.printer} print-receipt`}>
      <div className={styles.mouth} aria-hidden="true" />
      <div className={styles.slot}>
        <div ref={feed} className={styles.feed}>
          <article className={styles.slip} aria-labelledby="receipt-title">
            <p className={styles.copyLine}>
              {t.citizensCopy} ·{" "}
              <span lang={other}>{copy[other].citizensCopy}</span>
            </p>
            <header className={styles.head}>
              <p className={styles.org} translate="no">
                {org}
              </p>
              <h3 id="receipt-title" className={styles.title}>
                {t.receiptTitle}
                <span className={styles.serial}>{t.serial(serial)}</span>
              </h3>
            </header>

            <dl className={styles.lines}>
              <div>
                <dt>{t.rPurpose}</dt>
                <dd>{purposeName}</dd>
              </div>
              <div>
                <dt>{t.rAction}</dt>
                <dd className={styles.action}>
                  {event.action === "grant" ? t.actionGrant : t.actionWithdraw}
                </dd>
              </div>
              <div>
                <dt>{t.rTime}</dt>
                <dd>
                  {when.date}
                  <br />
                  {when.time}
                </dd>
              </div>
              <div>
                <dt>{t.rNotice}</dt>
                <dd translate="no">{event.noticeVersion}</dd>
              </div>
              <div>
                <dt>{t.rEntry}</dt>
                <dd>{event.seq + 1}</dd>
              </div>
            </dl>

            <div className={styles.evidence}>
              <div className={styles.hash}>
                <p className={styles.hashLabel}>{t.rHash}</p>
                <p className={styles.hashShort} translate="no">
                  {short}
                </p>
                <p className={styles.sig}>
                  {event.sig ? t.signed : t.unsigned}
                </p>
                <button
                  type="button"
                  className={styles.copy}
                  onClick={copyHash}
                >
                  {copied ? t.copied : t.copyHash}
                </button>
              </div>
              <Fingerprint
                hash={event.hash}
                label={t.fingerprintLabel(short)}
                className={styles.glyph}
              />
            </div>

            <details className={styles.full}>
              <summary>{t.showHash}</summary>
              <p translate="no">{groupedHash(event.hash)}</p>
            </details>

            <p className={styles.keep}>{t.keep}</p>
            <div
              ref={printHead}
              className={styles.unprinted}
              aria-hidden="true"
            />
          </article>
        </div>
      </div>

      <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={save}>
          {t.saveReceipt}
        </button>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => window.print()}
        >
          {t.printReceipt}
        </button>
      </div>
    </div>
  );
}
