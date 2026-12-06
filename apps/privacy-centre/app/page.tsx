import { ConsentEvent } from "@consent/contracts";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PurposeLedger } from "../components/PurposeLedger";
import { currentConsent } from "../lib/consent-state";
import { CUSTOMER, notice } from "../lib/fixtures/notice";
import seed from "../lib/fixtures/seed-events.json";
import { copy, formatDate, formatWhen, type Locale } from "../lib/i18n";
import styles from "./page.module.css";

const locale: Locale = "en";
const t = copy[locale];
const org = CUSTOMER[locale];

export const metadata: Metadata = {
  title: { absolute: `Your data at ${CUSTOMER.en} · Privacy Centre` },
  description: `What ${CUSTOMER.en} uses your data for, why, and for how long. Give or withdraw consent for each purpose, with the same single step.`,
};

// Sample history, validated against the contract so the page fails loudly if
// the fixture drifts from the real shape.
const events = seed.events.map((e) => ConsentEvent.parse(e));

export default function PrivacyCentrePage() {
  const purposeIds = notice.purposes.map((p) => p.id);
  const state = currentConsent(purposeIds, events);
  const initial = Object.fromEntries(
    Object.entries(state).map(([id, s]) => [
      id,
      { ...s, when: s.at ? formatWhen(s.at, locale) : null },
    ]),
  );

  return (
    <>
      <a className="skip-link" href="#choices">
        {t.skip}
      </a>

      <header className={styles.masthead}>
        <div className={styles.wrap}>
          <p className={styles.brand}>
            <span translate="no">{org}</span>
            <span className={styles.centre}>{t.centre}</span>
          </p>
        </div>
      </header>

      <main className={styles.wrap}>
        <section className={styles.intro}>
          <h1 className={styles.title}>
            <span className={styles.kicker}>{withBrand(t.kicker, org)}</span>
            <span className={styles.statement}>
              {t.statement(notice.purposes.length)}
            </span>
          </h1>
          <p className={styles.lede}>{t.lede}</p>
        </section>

        <section
          id="choices"
          className={styles.choices}
          aria-labelledby="choices-title"
        >
          <div className={styles.choicesHead}>
            <h2 id="choices-title" className={styles.h2}>
              {t.ledgerTitle}
            </h2>
            <p className={styles.meta}>
              {t.noticeMeta(
                notice.version,
                formatDate(notice.publishedAt, locale),
              )}
            </p>
          </div>
          <PurposeLedger
            locale={locale}
            purposes={notice.purposes}
            initial={initial}
          />
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.wrap}>
          <p>
            {withBrand(t.contact, org)} {t.complaints}{" "}
            <a
              href={`mailto:${notice.fiduciary.grievanceEmail}`}
              translate="no"
            >
              {notice.fiduciary.grievanceEmail}
            </a>
          </p>
          <p className={styles.disclaimer}>{t.disclaimer}</p>
        </div>
      </footer>
    </>
  );
}

/** Puts the brand into a copy template, marked so browsers don't translate it. */
function withBrand(template: string, brand: string): ReactNode {
  const [before = "", after = ""] = template.split("{org}");
  return (
    <>
      {before}
      <span translate="no">{brand}</span>
      {after}
    </>
  );
}
