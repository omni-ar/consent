import { ConsentEvent } from "@consent/contracts";
import type { Metadata } from "next";
import { currentConsent } from "../../lib/consent-state";
import { CUSTOMER, notice } from "../../lib/fixtures/notice";
import { sampleRequests } from "../../lib/fixtures/requests";
import seed from "../../lib/fixtures/seed-events.json";
import { copy, formatDate, formatWhen, type Locale } from "../../lib/i18n";
import { requestView } from "../../lib/request-view";
import { LIVE } from "../../lib/live";
import { legalDaySeconds, localePath, withBrand } from "../../lib/site";
import { Masthead, SiteFooter } from "../Chrome";
import { PrivacyCentre } from "../PrivacyCentre";
import { LiveRequests } from "../LiveRequests";
import { RequestsList } from "../RequestsList";
import { SimulatedTicker } from "../SimulatedTicker";
import styles from "./page.module.css";

// Sample history, validated against the contract so the page fails loudly if
// the fixture drifts from the real shape.
const events = seed.events.map((e) => ConsentEvent.parse(e));

export function homeMetadata(locale: Locale): Metadata {
  return locale === "hi"
    ? {
        title: { absolute: `${CUSTOMER.hi} में आपका डेटा · प्राइवेसी सेंटर` },
        description: `${CUSTOMER.hi} आपके डेटा का इस्तेमाल किस काम के लिए, क्यों और कितने समय तक करता है। हर उद्देश्य के लिए एक ही कदम में सहमति दें या वापस लें।`,
        alternates: { canonical: "/hi", languages: { en: "/", hi: "/hi" } },
      }
    : {
        title: { absolute: `Your data at ${CUSTOMER.en} · Privacy Centre` },
        description: `What ${CUSTOMER.en} uses your data for, why, and for how long. Give or withdraw consent for each purpose, with the same single step.`,
        alternates: { canonical: "/", languages: { en: "/", hi: "/hi" } },
      };
}

/** The Privacy Centre home, in either language. `now` is injected for the legal clocks. */
export function HomePage({ locale, now }: { locale: Locale; now: Date }) {
  const t = copy[locale];
  const org = CUSTOMER[locale];
  const purposeIds = notice.purposes.map((p) => p.id);
  const state = currentConsent(purposeIds, events);
  const initialRows = Object.fromEntries(
    Object.entries(state).map(([id, s]) => [
      id,
      { ...s, when: s.at ? formatWhen(s.at, locale) : null },
    ]),
  );
  const initialWhen = Object.fromEntries(
    events.map((e) => [e.eventId, formatWhen(e.occurredAt, locale)]),
  );

  const L = legalDaySeconds();
  const rows = sampleRequests(now, L).map((r) => {
    const v = requestView(r, now, locale);
    return {
      requestId: r.requestId,
      href: localePath(locale, `/requests/${r.requestId}`),
      type: t.requestType[r.type],
      latestStage: v.latestStage,
      status: v.status,
      late: v.clock.overdue,
      cells: v.cells.map(({ day, state, isDeadline }) => ({
        day,
        state,
        isDeadline,
      })),
    };
  });

  return (
    <>
      <a className="skip-link" href="#choices">
        {t.skip}
      </a>
      <Masthead locale={locale} path="/" />

      <main className={`${styles.wrap} ${styles.layout}`}>
        <section className={styles.intro}>
          <h1 className={styles.title}>
            <span className={styles.kicker}>{withBrand(t.kicker, org)}</span>
            <span className={styles.statement}>
              {t.statement(notice.purposes.length)}
            </span>
          </h1>
          <p className={styles.lede}>{t.lede}</p>
        </section>

        <PrivacyCentre
          locale={locale}
          org={org}
          noticeVersion={notice.version}
          noticeMeta={t.noticeMeta(
            notice.version,
            formatDate(notice.publishedAt, locale),
          )}
          purposes={notice.purposes}
          events={events}
          publicKey={seed.publicKey}
          algorithm={seed.algorithm}
          initialRows={initialRows}
          initialWhen={initialWhen}
          requests={
            LIVE ? (
              <LiveRequests locale={locale} />
            ) : (
              <RequestsList
                title={t.requestsTitle}
                lede={t.requestsLede}
                columns={{
                  request: t.colRequest,
                  type: t.colType,
                  stage: t.colStatus,
                  clock: t.colClock,
                }}
                rows={rows}
              />
            )
          }
        />
      </main>

      <SiteFooter locale={locale} />
      <SimulatedTicker seconds={L === 86_400 ? null : L} />
    </>
  );
}
