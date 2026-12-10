import type { RightsRequest } from "@consent/contracts";
import type { Metadata } from "next";
import { CUSTOMER } from "../../lib/fixtures/notice";
import { copy, formatDate, type Locale } from "../../lib/i18n";
import { requestView } from "../../lib/request-view";
import { localePath, withBrand } from "../../lib/site";
import { Masthead, SiteFooter } from "../Chrome";
import { ErasedKept } from "../ErasedKept";
import { LegalClock } from "../LegalClock";
import { SimulatedTicker } from "../SimulatedTicker";
import { LiveRequest } from "../LiveRequest";
import { StageStamps } from "../StageStamps";
import styles from "./RequestPage.module.css";

export function requestMetadata(
  locale: Locale,
  r: RightsRequest | undefined,
): Metadata {
  const t = copy[locale];
  if (!r) return { title: t.notFoundTitle, robots: { index: false } };
  const path = `/requests/${r.requestId}`;
  return {
    title: `${t.requestTitle[r.type]} ${r.requestId}`,
    description: `${t.requestNo(r.requestId)}: ${t.clockTitle}, ${t.stagesTitle.toLowerCase()}.`,
    // A person's own request: never indexed.
    robots: { index: false, follow: false },
    alternates: {
      canonical: localePath(locale, path),
      languages: { en: localePath("en", path), hi: localePath("hi", path) },
    },
  };
}

/**
 * The request tracker (DESIGN.md §2, §7.4, §7.6): a headline statement of
 * where things stand, the legal-clock day strip, the stages as stamps and,
 * for an erasure, what was erased and what was kept and why.
 */
export function RequestPage({
  locale,
  request: r,
  now,
}: {
  locale: Locale;
  request: RightsRequest;
  now: Date;
}) {
  const t = copy[locale];
  const path = `/requests/${r.requestId}`;

  return (
    <>
      <a className="skip-link" href="#clock-title">
        {t.skip}
      </a>
      <Masthead locale={locale} path={path} />

      <main className={styles.wrap}>
        <nav aria-label={t.breadcrumb} className={styles.crumbs}>
          <ol>
            <li>
              <a href={`${localePath(locale, "/")}#requests`}>{t.centre}</a>
            </li>
            <li aria-current="page">{t.requestNo(r.requestId)}</li>
          </ol>
        </nav>

        <RequestBody locale={locale} request={r} now={now} />
      </main>

      <SiteFooter locale={locale} />
      <SimulatedTicker
        seconds={r.legalDaySeconds === 86_400 ? null : r.legalDaySeconds}
      />
    </>
  );
}

/**
 * The tracker's content: headline statement, facts, legal clock, stamps and
 * (for an erasure) the erased/kept list. Presentational, so the server-
 * rendered prototype and the live client page render exactly the same thing.
 */
export function RequestBody({
  locale,
  request: r,
  now,
}: {
  locale: Locale;
  request: RightsRequest;
  now: Date;
}) {
  const t = copy[locale];
  const org = CUSTOMER[locale];
  const v = requestView(r, now, locale);
  const summary = `${v.status}. ${v.due}.`;
  return (
    <>
      <header className={styles.intro}>
        <h1 className={styles.title}>
          <span className={styles.kicker}>
            {v.title}
            <span className={styles.id} translate="no">
              {r.requestId}
            </span>
          </span>
          <span className={styles.statement}>{v.statement}</span>
        </h1>
        <div className={styles.aside}>
          <dl className={styles.facts}>
            <div>
              <dt>{t.receivedLabel}</dt>
              <dd>{v.received}</dd>
            </div>
            <div>
              <dt>{t.dueLabel}</dt>
              <dd>{v.due.replace(`${t.dueLabel} `, "")}</dd>
            </div>
          </dl>
          <p className={styles.period}>{withBrand(v.periodNote, org)}</p>
        </div>
      </header>

      <LegalClock
        title={t.clockTitle}
        summary={summary}
        regionLabel={t.clockRegion}
        cells={v.cells}
        legend={{
          past: t.legendPast,
          today: t.legendToday,
          deadline: t.legendDeadline,
          stage: t.legendStage,
        }}
        simulated={v.simulated}
        headline={v.status}
        due={v.due}
      />

      <StageStamps
        title={t.stagesTitle}
        requestId={r.requestId}
        stamps={v.stamps}
      />

      {r.outcome ? (
        <ErasedKept
          title={t.outcomeTitle}
          erasedTitle={t.erasedTitle}
          keptTitle={t.keptTitle}
          erased={r.outcome.erased.map((e) => ({
            label: e.label[locale],
            when: t.erasedOn(formatDate(e.erasedAt, locale)),
          }))}
          kept={r.outcome.retained.map((k) => ({
            label: k.label[locale],
            basis: k.basis[locale],
            eraseBy: t.eraseBy(
              formatDate(`${k.eraseBy}T00:00:00+05:30`, locale),
            ),
          }))}
        />
      ) : (
        <div className={styles.spacer} />
      )}
    </>
  );
}

/** Live mode: the same chrome, with the tracker fetched in the browser. */
export function LiveRequestPage({
  locale,
  requestId,
}: {
  locale: Locale;
  requestId: string;
}) {
  const t = copy[locale];
  const path = `/requests/${requestId}`;
  return (
    <>
      <Masthead locale={locale} path={path} />
      <main className={styles.wrap}>
        <nav aria-label={t.breadcrumb} className={styles.crumbs}>
          <ol>
            <li>
              <a href={`${localePath(locale, "/")}#requests`}>{t.centre}</a>
            </li>
            <li aria-current="page">{t.requestNo(requestId)}</li>
          </ol>
        </nav>
        <LiveRequest locale={locale} requestId={requestId} />
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}

export function liveRequestMetadata(
  locale: Locale,
  requestId: string,
): Metadata {
  return {
    title: copy[locale].requestNo(requestId),
    robots: { index: false, follow: false },
  };
}
