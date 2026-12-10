"use client";

import type { Purpose } from "@consent/contracts";
import type { PurposeConsent } from "../lib/consent-state";
import { copy, type Locale } from "../lib/i18n";
import { ConsentSwitch } from "./ConsentSwitch";
import styles from "./PurposeLedger.module.css";

export interface RowState extends PurposeConsent {
  /** Pre-formatted on the server for the first render, so hydration matches. */
  when: { date: string; time: string } | null;
}

interface Props {
  locale: Locale;
  purposes: readonly Purpose[];
  rows: Record<string, RowState>;
  onChange: (purpose: Purpose, given: boolean) => void;
  /** Serial of the receipt printed for a purpose in this visit, if any. */
  printed: Record<string, string>;
  /** Live mode, signed out: no switches, a way to sign in instead (never sample data). */
  locked?: { href: string; label: string } | undefined;
}

/**
 * The purpose ledger (DESIGN.md §7.5): one hairline row per purpose with its
 * plain-language why, the data used, how long it's kept, what changes if you
 * turn it off, the exact wording behind a disclosure, and the consent switch.
 * State lives in PrivacyCentre, which also writes the ledger entry and
 * prints the receipt for each change.
 */
export function PurposeLedger({
  locale,
  purposes,
  rows,
  onChange,
  printed,
  locked,
}: Props) {
  const t = copy[locale];

  return (
    <>
      <div className={styles.columns} aria-hidden="true">
        <span>{t.colNo}</span>
        <span>{t.colPurpose}</span>
        <span>{t.colConsent}</span>
      </div>
      <ol className={styles.ledger}>
        {purposes.map((purpose, i) => {
          const row = rows[purpose.id];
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

              {locked ? (
                <div className={styles.consent}>
                  <a className={styles.locked} href={locked.href}>
                    {locked.label}
                  </a>
                </div>
              ) : (
                <div className={styles.consent}>
                  <ConsentSwitch
                    checked={given}
                    onCheckedChange={(next) => onChange(purpose, next)}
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
                  {printed[purpose.id] ? (
                    <a className={styles.receiptLink} href="#receipt">
                      {t.seeReceipt}{" "}
                      <span translate="no">
                        {t.serial(printed[purpose.id]!)}
                      </span>
                    </a>
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
