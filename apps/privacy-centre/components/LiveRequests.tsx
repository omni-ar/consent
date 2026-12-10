"use client";

import type { RightsRequest } from "@consent/contracts";
import { useEffect, useRef, useState } from "react";
import { copy, type Locale } from "../lib/i18n";
import { LIVE, live, readSession } from "../lib/live";
import { requestView } from "../lib/request-view";
import { localePath } from "../lib/site";
import styles from "./LiveRequests.module.css";
import { RequestsList } from "./RequestsList";

/**
 * "Your requests", live: the citizen's own requests from the data plane, and
 * the way to ask for erasure. Erasure is destructive, so it takes a second,
 * explicit step that says what may have to be kept (DESIGN.md §7.11).
 */
export function LiveRequests({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [requests, setRequests] = useState<RightsRequest[] | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const confirmRef = useRef<HTMLButtonElement>(null);
  // Known only in the browser, after mount: the server never sees the session.
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const s = LIVE ? readSession() : null;
    if (!s) return;
    setSignedIn(true);
    let cancelled = false;
    live
      .myRequests(s)
      .then((list) => !cancelled && setRequests(list))
      .catch(() => !cancelled && setRequests([]));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  async function erase() {
    const s = readSession();
    if (!s) return;
    setBusy(true);
    try {
      const r = await live.newRequest(s, "erasure");
      setRequests((prev) => [r, ...(prev ?? [])]);
      setMessage(t.eraseSent(r.requestId));
      setConfirming(false);
    } catch {
      setMessage(t.saveFailed);
    } finally {
      setBusy(false);
    }
  }

  if (!signedIn) return null;
  const now = new Date();
  const rows = (requests ?? [])
    .slice()
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
    .map((r) => {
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
    <div className={styles.live}>
      {requests && requests.length === 0 ? null : (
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
      )}
      {requests && requests.length === 0 ? (
        <section className={styles.empty} aria-labelledby="requests-title">
          <h2 id="requests-title">{t.requestsTitle}</h2>
          <p>{t.noRequests}</p>
        </section>
      ) : null}

      <div className={styles.actions}>
        {confirming ? (
          <div
            className={styles.confirm}
            role="group"
            aria-labelledby="erase-title"
          >
            <p id="erase-title" className={styles.confirmTitle}>
              {t.eraseConfirmTitle}
            </p>
            <p>{t.eraseConfirmBody}</p>
            <div className={styles.buttons}>
              <button
                ref={confirmRef}
                type="button"
                className={styles.primary}
                onClick={erase}
                disabled={busy}
              >
                {t.eraseConfirm}
              </button>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => setConfirming(false)}
                disabled={busy}
              >
                {t.eraseCancel}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className={styles.secondary}
            onClick={() => setConfirming(true)}
          >
            {t.eraseAsk}
          </button>
        )}
        <p className="visually-hidden" role="status" aria-live="polite">
          {message}
        </p>
      </div>
    </div>
  );
}
