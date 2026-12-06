"use client";

import type { Purpose } from "@consent/contracts";
import { useState } from "react";
import type { PurposeConsent } from "../lib/consent-state";
import { copy, formatWhen, type Locale } from "../lib/i18n";
import { ConsentSwitch } from "./ConsentSwitch";
import styles from "./PurposeLedger.module.css";

interface RowState extends PurposeConsent {
  /** Pre-formatted on the server for the first render, so hydration matches. */
  when: { date: string; time: string } | null;
}

interface Props {
  locale: Locale;
  purposes: readonly Purpose[];
  initial: Record<string, RowState>;
}

/**
 * The purpose ledger (DESIGN.md §7.5): one hairline row per purpose with its
 * plain-language why, the data used, how long it's kept, what changes if you
 * turn it off, the exact wording behind a disclosure, and the consent switch.
 *
 * Prototype: changes live in this page only. The receipt (§7.2) and the real
 * ledger write arrive in the next milestones.
 */
export function PurposeLedger({ locale, purposes, initial }: Props) {
  const t = copy[locale];
  const [state, setState] = useState(initial);
  const [announcement, setAnnouncement] = useState("");

  function change(purpose: Purpose, given: boolean) {
    const at = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      [purpose.id]: {
        given,
        lastAction: given ? "grant" : "withdraw",
        at,
        when: formatWhen(at, locale),
      },
    }));
    setAnnouncement(t.announce(purpose.name[locale], given));
  }

  return (
    <>
      <div className={styles.columns} aria-hidden="true">
        <span>{t.colNo}</span>
        <span>{t.colPurpose}</span>
        <span>{t.colConsent}</span>
      </div>
      <ol className={styles.ledger}>
        {purposes.map((purpose, i) => {
          const row = state[purpose.id];
          const given = row?.given ?? false;
          const headingId = `purpose-${purpose.id}`;
          const stateId = `purpose-${purpose.id}-state`;
          return (
            <li key={purpose.id} className={styles.row}>
              <span className={styles.no} aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>

              <div className={styles.body}>
                <h3 id={headingId} className={styles.name}>
                  {purpose.name[locale]}
                </h3>
                <p className={styles.why}>{purpose.why[locale]}</p>

                <dl className={styles.facts}>
                  <div>
                    <dt>{t.dataUsed}</dt>
                    <dd>
                      {purpose.dataItems.map((d) => d[locale]).join(", ")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t.keptFor}</dt>
                    <dd>{purpose.retention[locale]}</dd>
                  </div>
                  <div>
                    <dt>{t.ifOff}</dt>
                    <dd>{purpose.ifWithdrawn[locale]}</dd>
                  </div>
                </dl>

                <details className={styles.wording}>
                  <summary>{t.exactWording}</summary>
                  <p>{purpose.exactWording[locale]}</p>
                </details>
              </div>

              <div className={styles.consent}>
                <ConsentSwitch
                  checked={given}
                  onCheckedChange={(next) => change(purpose, next)}
                  labelledBy={headingId}
                  describedBy={stateId}
                />
                <p id={stateId} className={styles.state}>
                  <span
                    className={given ? styles.given : styles.notGiven}
                    data-state={given ? "given" : "not-given"}
                  >
                    {given ? t.given : t.notGiven}
                  </span>
                  {row?.when == null ? (
                    <span className={styles.when}>{t.noChoice}</span>
                  ) : (
                    <span className={styles.when}>
                      {given
                        ? t.since(row.when.date)
                        : t.withdrawnOn(row.when.date)}
                      <br />
                      {row.when.time}
                    </span>
                  )}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="visually-hidden" aria-live="polite" role="status">
        {announcement}
      </p>
    </>
  );
}
