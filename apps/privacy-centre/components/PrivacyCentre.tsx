"use client";

import {
  hashEvent,
  type ChainedEvent,
  type ConsentEventBody,
  type Purpose,
} from "@consent/contracts";
import { useRef, useState, type ReactNode } from "react";
import { copy, formatWhen, type Locale } from "../lib/i18n";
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
  /** The ledger so far (sample history, signed). */
  events: readonly ChainedEvent[];
  publicKey: string;
  algorithm: string;
  initialRows: Record<string, RowState>;
  /** Times pre-formatted on the server, keyed by eventId, so hydration matches. */
  initialWhen: Record<string, When>;
  /** The server-rendered "Your requests" register, placed after the receipt desk. */
  requests?: ReactNode;
}

/**
 * The interactive part of the Privacy Centre: the purpose ledger, the
 * receipt desk and the chain check share one ledger. A switch change appends
 * a real entry (hashed and linked with Web Crypto) and prints its receipt.
 *
 * Prototype: entries made here are chained but unsigned, because signing
 * belongs to the data plane (ADR 0001), which arrives in Week 2. The receipt
 * says so instead of pretending.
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
  const [rows, setRows] = useState(initialRows);
  const [events, setEvents] = useState<readonly ChainedEvent[]>(seedEvents);
  const [whenById, setWhenById] = useState(initialWhen);
  const [printKey, setPrintKey] = useState(0);
  const [printed, setPrinted] = useState<Record<string, string>>({});
  const [announcement, setAnnouncement] = useState("");

  // Appends are serialised, so rapid toggles still form one unbroken chain.
  const ledger = useRef<readonly ChainedEvent[]>(seedEvents);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const names = Object.fromEntries(purposes.map((p) => [p.id, p.name[locale]]));

  function change(purpose: Purpose, given: boolean) {
    const at = new Date().toISOString();
    const when = formatWhen(at, locale);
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
      const entry: ChainedEvent = { ...body, hash: await hashEvent(body) };
      ledger.current = [...ledger.current, entry];
      const serial = serialOf(entry.seq);
      setEvents(ledger.current);
      setWhenById((prev) => ({ ...prev, [entry.eventId]: when }));
      setPrintKey((k) => k + 1);
      setPrinted((prev) => ({ ...prev, [purpose.id]: serial }));
      setAnnouncement(
        `${t.announce(purpose.name[locale], given)} ${t.printed(t.serial(serial))}`,
      );
    });
  }

  const latest = events[events.length - 1];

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
        </div>
        <PurposeLedger
          locale={locale}
          purposes={purposes}
          rows={rows}
          onChange={change}
          printed={printed}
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
              publicKey={publicKey}
              algorithm={algorithm}
              printKey={printKey}
            />
          ) : null}
        </div>
      </aside>

      {requests}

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
          publicKey={publicKey}
          purposeNames={names}
        />
      </section>

      <p className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>
    </>
  );
}
