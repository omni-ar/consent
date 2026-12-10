"use client";

import {
  hashEvent,
  type ChainedEvent,
  type ConsentEventBody,
  type PublicKeys,
  type Purpose,
} from "@consent/contracts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { currentConsent } from "../lib/consent-state";
import { copy, formatWhen, type Locale } from "../lib/i18n";
import {
  LIVE,
  clearSession,
  live,
  readSession,
  type Session,
} from "../lib/live";
import { localePath } from "../lib/site";
import { ulid } from "../lib/ulid";
import { ChainCheck } from "./ChainCheck";
import styles from "./PrivacyCentre.module.css";
import { PurposeLedger, type RowState } from "./PurposeLedger";
import { Receipt, serialOf } from "./Receipt";

type When = { date: string; time: string };

interface Props {
  locale: Locale;
  org: string;
  noticeVersion: string;
  noticeMeta: string;
  purposes: readonly Purpose[];
  /** The ledger so far (prototype: the signed sample history). */
  events: readonly ChainedEvent[];
  publicKey: PublicKeys;
  algorithm: string;
  initialRows: Record<string, RowState>;
  /** Times pre-formatted on the server, keyed by eventId, so hydration matches. */
  initialWhen: Record<string, When>;
  /** The "Your requests" register, placed after the receipt desk. */
  requests?: ReactNode;
}

type LiveStatus = "off" | "loading" | "signed-out" | "ready";

/**
 * The interactive part of the Privacy Centre: the purpose ledger, the
 * receipt desk and the chain check share one ledger.
 *
 * - Prototype (no data plane configured): changes are hashed and chained in
 *   the browser but unsigned, and the receipt says so (D39).
 * - Live (NEXT_PUBLIC_DATA_PLANE_URL): the citizen's chain is loaded from
 *   the customer's data plane; each change is written there and comes back
 *   signed. Signed out, no personal state is shown: never sample data.
 */
export function PrivacyCentre({
  locale,
  org,
  noticeVersion,
  noticeMeta,
  purposes,
  events: seedEvents,
  publicKey,
  algorithm,
  initialRows,
  initialWhen,
  requests,
}: Props) {
  const t = copy[locale];
  const [status, setStatus] = useState<LiveStatus>(LIVE ? "loading" : "off");
  const [session, setSession] = useState<Session | null>(null);
  const [keys, setKeys] = useState<PublicKeys>(publicKey);
  const [rows, setRows] = useState(initialRows);
  const [events, setEvents] = useState<readonly ChainedEvent[]>(
    LIVE ? [] : seedEvents,
  );
  const [whenById, setWhenById] = useState(initialWhen);
  const [printKey, setPrintKey] = useState(0);
  const [printed, setPrinted] = useState<Record<string, string>>({});
  const [announcement, setAnnouncement] = useState("");

  // Appends are serialised, so rapid toggles still form one unbroken chain.
  const ledger = useRef<readonly ChainedEvent[]>(LIVE ? [] : seedEvents);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const names = Object.fromEntries(purposes.map((p) => [p.id, p.name[locale]]));
  const ids = purposes.map((p) => p.id);

  const rowsFrom = (list: readonly ChainedEvent[]) =>
    Object.fromEntries(
      Object.entries(currentConsent(ids, list as never)).map(([id, s]) => [
        id,
        { ...s, when: s.at ? formatWhen(s.at, locale) : null },
      ]),
    );

  // Live: load the citizen's own chain from the data plane (an external system).
  useEffect(() => {
    if (!LIVE) return;
    const s = readSession();
    if (!s) {
      setStatus("signed-out");
      return;
    }
    let cancelled = false;
    live
      .myConsent(s)
      .then(({ events: list, keys: k }) => {
        if (cancelled) return;
        ledger.current = list;
        setSession(s);
        setKeys(k);
        setEvents(list);
        setRows(rowsFrom(list));
        setWhenById(
          Object.fromEntries(
            list.map((e) => [e.eventId, formatWhen(e.occurredAt, locale)]),
          ),
        );
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("signed-out");
      });
    return () => {
      cancelled = true;
    };
    // Load once per page view: the session can't change underneath us.
  }, []);

  function printReceipt(
    entry: ChainedEvent,
    purpose: Purpose,
    given: boolean,
    when: When,
  ) {
    ledger.current = [...ledger.current, entry];
    const serial = serialOf(entry.seq);
    setEvents(ledger.current);
    setWhenById((prev) => ({ ...prev, [entry.eventId]: when }));
    setPrintKey((k) => k + 1);
    setPrinted((prev) => ({ ...prev, [purpose.id]: serial }));
    setAnnouncement(
      `${t.announce(purpose.name[locale], given)} ${t.printed(t.serial(serial))}`,
    );
  }

  function change(purpose: Purpose, given: boolean) {
    const at = new Date().toISOString();
    const when = formatWhen(at, locale);
    const before = rows[purpose.id];
    setRows((prev) => ({
      ...prev,
      [purpose.id]: {
        given,
        lastAction: given ? "grant" : "withdraw",
        at,
        when,
      },
    }));

    queue.current = queue.current.then(async () => {
      if (LIVE) {
        if (!session) return;
        try {
          const entry = await live.setConsent(
            session,
            purpose.id,
            given ? "grant" : "withdraw",
          );
          printReceipt(
            entry,
            purpose,
            given,
            formatWhen(entry.occurredAt, locale),
          );
        } catch {
          // Not saved: put the switch back and say so.
          if (before) setRows((prev) => ({ ...prev, [purpose.id]: before }));
          setAnnouncement(t.saveFailed);
        }
        return;
      }
      const last = ledger.current[ledger.current.length - 1];
      if (!last) return;
      const body: ConsentEventBody = {
        tenantId: last.tenantId,
        principalId: last.principalId,
        eventId: ulid(Date.parse(at)),
        seq: last.seq + 1,
        purposeId: purpose.id,
        action: given ? "grant" : "withdraw",
        noticeVersion,
        occurredAt: at,
        prevHash: last.hash,
      };
      printReceipt(
        { ...body, hash: await hashEvent(body) },
        purpose,
        given,
        when,
      );
    });
  }

  const latest = events[events.length - 1];
  const signedOut = status === "signed-out";

  return (
    <>
      <section
        id="choices"
        className={styles.choices}
        aria-labelledby="choices-title"
      >
        <div className={styles.head}>
          <h2 id="choices-title" className={styles.h2}>
            {t.ledgerTitle}
          </h2>
          <p className={styles.meta}>{noticeMeta}</p>
          {status === "ready" ? (
            <button
              type="button"
              className={styles.signOut}
              onClick={() => {
                clearSession();
                window.location.assign(localePath(locale, "/"));
              }}
            >
              {t.signOut}
            </button>
          ) : null}
        </div>
        {signedOut ? (
          <p className={styles.prompt}>
            {t.signInPrompt}{" "}
            <a href={localePath(locale, "/sign-in")}>{t.signInToChoose}</a>
          </p>
        ) : null}
        {status === "loading" ? (
          <p className={styles.prompt} role="status">
            {t.loadingChoices}
          </p>
        ) : null}
        <PurposeLedger
          locale={locale}
          purposes={purposes}
          rows={rows}
          onChange={change}
          printed={printed}
          locked={
            status === "signed-out" || status === "loading"
              ? {
                  href: localePath(locale, "/sign-in"),
                  label: t.signInToChoose,
                }
              : undefined
          }
        />
      </section>

      <aside id="receipt" className={styles.desk} aria-labelledby="desk-title">
        <div className={styles.sticky}>
          {/* A label over the printer, not a section heading: the slip's own
              title is the heading inside this aside. */}
          <p id="desk-title" className={styles.deskTitle}>
            {t.deskTitle}
          </p>
          {latest ? (
            <Receipt
              key={latest.eventId}
              locale={locale}
              org={org}
              event={latest}
              purposeName={names[latest.purposeId] ?? latest.purposeId}
              when={
                whenById[latest.eventId] ??
                formatWhen(latest.occurredAt, locale)
              }
              publicKey={keys}
              algorithm={algorithm}
              printKey={printKey}
            />
          ) : (
            <p className={styles.empty}>{t.noReceiptYet}</p>
          )}
        </div>
      </aside>

      {requests}

      {events.length > 0 ? (
        <section
          id="ledger"
          className={styles.chain}
          aria-labelledby="chain-title"
        >
          <h2 id="chain-title" className={styles.h2}>
            {t.chainTitle}
          </h2>
          <ChainCheck
            locale={locale}
            events={events}
            publicKey={keys}
            purposeNames={names}
          />
        </section>
      ) : null}

      <p className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>
    </>
  );
}
