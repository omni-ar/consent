"use client";

import {
  base64UrlToBytes,
  canonicalJson,
  hexToBytes,
  type ErasureReceipt,
  type Heartbeat,
  type RightsRequest,
} from "@consent/contracts";
import { clockState } from "@consent/legal-clock";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  LIVE,
  clearOps,
  ops,
  readOps,
  type CaseFile,
  type OpsSession,
} from "../../lib/ops";
import styles from "./console.module.css";
import { VitalSigns } from "./VitalSigns";

const TYPE: Record<RightsRequest["type"], string> = {
  access: "Access",
  correction: "Correction",
  erasure: "Erasure",
  grievance: "Complaint",
};
const STAGE: Record<string, string> = {
  received: "Received",
  verified: "Identity checked",
  sent: "Sent to systems",
  evidence: "Evidence back",
  closed: "Closed",
};

const IST = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});
const IST_TIME = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

interface Row {
  r: RightsRequest;
  closed: boolean;
  daysLeft: number;
  overdue: number;
  heat: "calm" | "warm" | "hot" | "done";
  label: string;
}

function toRow(r: RightsRequest, now: Date): Row {
  const closedAt = r.stages.find((s) => s.stage === "closed")?.at ?? null;
  const c = clockState(
    {
      receivedAt: r.receivedAt,
      periodDays: r.periodDays,
      legalDaySeconds: r.legalDaySeconds,
      closedAt,
    },
    now,
  );
  const heat = c.closed
    ? "done"
    : c.overdue || c.daysLeft <= 3
      ? "hot"
      : c.daysLeft <= 10
        ? "warm"
        : "calm";
  const label = c.closed
    ? `Closed day ${c.dayNumber}`
    : c.overdue
      ? `${c.daysOverdue} ${c.daysOverdue === 1 ? "day" : "days"} late`
      : `${c.daysLeft} days left`;
  return {
    r,
    closed: c.closed,
    daysLeft: c.daysLeft,
    overdue: c.daysOverdue,
    heat,
    label,
  };
}

/**
 * The operator console (DESIGN.md §7.7–7.9): a dense, keyboard-first case
 * board with deadline heat, an evidence drawer, and the vital-signs monitor.
 * Keys: j/k move, Enter opens, Esc closes, / or ⌘K jumps to the filter.
 * The filter and the open case live in the URL.
 */
export function Console() {
  const [session, setSession] = useState<OpsSession | null>(null);
  const [state, setState] = useState<
    "loading" | "ready" | "signed-out" | "error"
  >("loading");
  const [requests, setRequests] = useState<RightsRequest[]>([]);
  const [health, setHealth] = useState<Heartbeat[]>([]);
  const [filter, setFilter] = useState("");
  const [cursor, setCursor] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const filterRef = useRef<HTMLInputElement>(null);
  const tableRef = useRef<HTMLTableSectionElement>(null);

  // Load once: sign-in state, cases and health, plus the URL's filter/case.
  useEffect(() => {
    const s = LIVE ? readOps() : null;
    if (!s) {
      setState("signed-out");
      return;
    }
    const url = new URL(window.location.href);
    setFilter(url.searchParams.get("q") ?? "");
    setOpen(url.searchParams.get("case"));
    setSession(s);
    Promise.all([ops.cases(s), ops.health(s)])
      .then(([cases, hb]) => {
        setRequests(cases);
        setHealth(hb);
        setState("ready");
      })
      .catch(() => setState(readOps() ? "error" : "signed-out"));
  }, []);

  // Keep the URL in step (deep links, Back works).
  useEffect(() => {
    if (state !== "ready") return;
    const url = new URL(window.location.href);
    if (filter) url.searchParams.set("q", filter);
    else url.searchParams.delete("q");
    if (open) url.searchParams.set("case", open);
    else url.searchParams.delete("case");
    window.history.replaceState(null, "", url);
  }, [filter, open, state]);

  // "Now" moves on whenever the cases reload.
  const now = useMemo(() => new Date(), [requests]);
  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return requests
      .map((r) => toRow(r, now))
      .filter(
        (x) =>
          !q ||
          `${x.r.requestId} ${TYPE[x.r.type]} ${STAGE[x.r.stages.at(-1)!.stage]}`
            .toLowerCase()
            .includes(q),
      )
      .sort(
        (a, b) =>
          Number(a.closed) - Number(b.closed) || a.daysLeft - b.daysLeft,
      );
  }, [requests, filter, now]);

  const focusRow = useCallback(
    (i: number) => {
      const n = Math.max(0, Math.min(rows.length - 1, i));
      setCursor(n);
      tableRef.current?.querySelectorAll<HTMLElement>("tr")[n]?.focus();
    },
    [rows.length],
  );

  useEffect(() => {
    function onKey(e: globalThis.KeyboardEvent) {
      const typing = (e.target as HTMLElement)?.closest("input, textarea");
      if (
        (e.key === "k" && (e.metaKey || e.ctrlKey)) ||
        (e.key === "/" && !typing)
      ) {
        e.preventDefault();
        filterRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function onBoardKey(e: KeyboardEvent<HTMLTableSectionElement>) {
    if (e.key === "j" || e.key === "ArrowDown") {
      e.preventDefault();
      focusRow(cursor + 1);
    } else if (e.key === "k" || e.key === "ArrowUp") {
      e.preventDefault();
      focusRow(cursor - 1);
    } else if (e.key === "Enter" && rows[cursor]) {
      // Without this, the same key press reaches the drawer's Close button
      // (focused as the drawer opens) and closes it again at once.
      e.preventDefault();
      setOpen(rows[cursor]!.r.requestId);
    }
  }

  if (state === "signed-out") {
    return (
      <p className={styles.notice}>
        You’re signed out. <a href="/console/sign-in">Sign in as an operator</a>
        .
      </p>
    );
  }
  if (state === "loading")
    return (
      <p className={styles.notice} role="status">
        Loading cases…
      </p>
    );
  if (state === "error")
    return (
      <p className={styles.notice} role="alert">
        We couldn’t reach your data plane. Reload to try again.
      </p>
    );

  const openCount = rows.filter((x) => !x.closed).length;
  const lateCount = rows.filter((x) => x.overdue > 0).length;

  return (
    <div className={styles.console}>
      <header className={styles.bar}>
        <p className={styles.product} translate="no">
          Consent <span>console</span>
        </p>
        <p className={styles.counts}>
          <strong>{openCount}</strong> open ·{" "}
          <strong className={lateCount ? styles.late : undefined}>
            {lateCount}
          </strong>{" "}
          late
        </p>
        <button
          type="button"
          className={styles.link}
          onClick={() => {
            clearOps();
            window.location.assign("/console/sign-in");
          }}
        >
          Sign out
        </button>
      </header>

      <VitalSigns heartbeats={health} />

      <section aria-labelledby="board-title" className={styles.board}>
        <div className={styles.boardHead}>
          <h1 id="board-title" className={styles.h1}>
            Cases
          </h1>
          <label className={styles.filter}>
            <span className="visually-hidden">Filter cases</span>
            <input
              ref={filterRef}
              type="search"
              placeholder="Filter: request, type or stage…  ( / or ⌘K )"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Request</th>
                <th scope="col">Type</th>
                <th scope="col">Stage</th>
                <th scope="col">Received</th>
                <th scope="col">Deadline</th>
              </tr>
            </thead>
            <tbody ref={tableRef} onKeyDown={onBoardKey}>
              {rows.map((x, i) => (
                <tr
                  key={x.r.requestId}
                  tabIndex={i === cursor ? 0 : -1}
                  aria-selected={open === x.r.requestId}
                  onFocus={() => setCursor(i)}
                  onClick={() => {
                    setCursor(i);
                    setOpen(x.r.requestId);
                  }}
                  className={styles.row}
                >
                  <td className={styles.mono}>{x.r.requestId}</td>
                  <td>{TYPE[x.r.type]}</td>
                  <td>{STAGE[x.r.stages.at(-1)!.stage]}</td>
                  <td className={styles.mono}>
                    {IST.format(new Date(x.r.receivedAt))}
                  </td>
                  <td>
                    <span className={styles.heat} data-heat={x.heat}>
                      {x.label}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 ? (
            <p className={styles.empty}>
              {filter ? "No case matches that filter." : "No requests yet."}
            </p>
          ) : null}
        </div>
        <p className={styles.keys}>
          j / k to move · Enter to open · Esc to close · / to filter
        </p>
      </section>

      {open && session ? (
        <Drawer
          session={session}
          requestId={open}
          onClose={() => {
            setOpen(null);
            focusRow(cursor);
          }}
        />
      ) : null}
    </div>
  );
}

async function verifyReceipt(receipt: ErasureReceipt): Promise<boolean> {
  const { keys } = await ops.keys();
  const spki = keys[receipt.keyId];
  if (!spki) return false;
  const unsigned: Record<string, unknown> = { ...receipt };
  for (const k of ["digest", "keyId", "sig"]) delete unsigned[k];
  const digest = Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(canonicalJson(unsigned)),
      ),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  if (digest !== receipt.digest) return false;
  const key = await crypto.subtle.importKey(
    "spki",
    base64UrlToBytes(spki).slice(),
    { name: "Ed25519" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify(
    { name: "Ed25519" },
    key,
    base64UrlToBytes(receipt.sig).slice(),
    hexToBytes(receipt.digest).slice(),
  );
}

/** The evidence drawer (DESIGN.md §7.8): slides in from the right, traps focus, Esc closes. */
function Drawer({
  session,
  requestId,
  onClose,
}: {
  session: OpsSession;
  requestId: string;
  onClose: () => void;
}) {
  const [file, setFile] = useState<CaseFile | null>(null);
  const [error, setError] = useState(false);
  const [verified, setVerified] = useState<boolean | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setFile(null);
    setVerified(null);
    ops
      .caseFile(session, requestId)
      .then(async (f) => {
        if (cancelled) return;
        setFile(f);
        if (f.receipt) setVerified(await verifyReceipt(f.receipt));
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [session, requestId]);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button, a")?.focus();
  }, [file]);

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") return onClose();
    if (e.key !== "Tab") return;
    const items = [
      ...(ref.current?.querySelectorAll<HTMLElement>("button, a[href]") ?? []),
    ];
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  async function download() {
    const data = await ops.exportFile(session, requestId);
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `consent-audit-${requestId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const r = file?.request;
  const evidenceFor = (h: string) =>
    file?.evidence.find((e) => e.handlerId === h);
  const receiptStatus = (h: string) =>
    file?.receipt?.handlers.find((x) => x.handlerId === h)?.status;

  return (
    <div className={styles.scrim} onClick={onClose}>
      <div
        ref={ref}
        className={`${styles.drawer} print-case`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="case-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKey}
      >
        <div className={styles.drawerHead}>
          <h2 id="case-title" className={styles.h2}>
            <span className={styles.mono}>{requestId}</span>{" "}
            {r ? TYPE[r.type] : ""}
          </h2>
          <button type="button" className={styles.close} onClick={onClose}>
            Close
          </button>
        </div>
        {error ? <p role="alert">We couldn’t load this case.</p> : null}
        {!file && !error ? <p role="status">Loading case…</p> : null}
        {r && file ? (
          <>
            <dl className={styles.facts}>
              <div>
                <dt>Received</dt>
                <dd>{IST_TIME.format(new Date(r.receivedAt))} IST</dd>
              </div>
              <div>
                <dt>Period</dt>
                <dd>{r.periodDays} days (published)</dd>
              </div>
              <div>
                <dt>Now</dt>
                <dd>
                  <span
                    className={styles.heat}
                    data-heat={toRow(r, new Date()).heat}
                  >
                    {toRow(r, new Date()).label}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Principal</dt>
                <dd className={styles.mono}>{r.principalId}</dd>
              </div>
            </dl>

            <h3 className={styles.h3}>Stages</h3>
            <ol className={styles.stages}>
              {r.stages.map((s) => (
                <li key={s.stage}>
                  <span>{STAGE[s.stage]}</span>{" "}
                  <span className={styles.mono}>
                    {IST_TIME.format(new Date(s.at))}
                  </span>
                </li>
              ))}
            </ol>

            {r.type === "erasure" ? (
              <>
                <h3 className={styles.h3}>Handlers</h3>
                <table className={styles.mini}>
                  <thead>
                    <tr>
                      <th scope="col">Handler</th>
                      <th scope="col">Holds</th>
                      <th scope="col">Evidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {file.handlers.map((h) => {
                      const ev = evidenceFor(h.handlerId);
                      const status = ev
                        ? "Received"
                        : receiptStatus(h.handlerId) === "no-evidence"
                          ? "None: overdue"
                          : "Waiting";
                      return (
                        <tr key={h.handlerId}>
                          <td className={styles.mono}>{h.handlerId}</td>
                          <td>{h.categories.join(", ")}</td>
                          <td
                            data-status={
                              ev ? "ok" : status === "Waiting" ? "wait" : "bad"
                            }
                            className={styles.status}
                          >
                            {status}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <h3 className={styles.h3}>Erased and kept</h3>
                <ul className={styles.items}>
                  {file.evidence
                    .flatMap((e) => e.erased)
                    .map((x) => (
                      <li key={`e-${x.handlerId}-${x.label.en}`}>
                        <s>{x.label.en}</s>{" "}
                        <span className={styles.muted}>
                          erased {IST.format(new Date(x.erasedAt))}
                        </span>
                      </li>
                    ))}
                  {file.evidence
                    .flatMap((e) => e.retained)
                    .map((x) => (
                      <li key={`k-${x.handlerId}-${x.label.en}`}>
                        {x.label.en}{" "}
                        <span className={styles.kept}>
                          kept until {x.eraseBy}: {x.basis.en}
                        </span>
                      </li>
                    ))}
                  {file.evidence.length === 0 ? (
                    <li className={styles.muted}>No evidence yet.</li>
                  ) : null}
                </ul>
              </>
            ) : null}

            <h3 className={styles.h3}>Receipt</h3>
            {file.receipt ? (
              <p>
                Signed with{" "}
                <span className={styles.mono}>{file.receipt.keyId}</span>:{" "}
                <strong className={verified ? styles.ok : styles.bad}>
                  {verified === null
                    ? "checking…"
                    : verified
                      ? "signature valid"
                      : "signature does NOT verify"}
                </strong>
              </p>
            ) : (
              <p className={styles.muted}>
                Not closed yet: the signed receipt comes at the end.
              </p>
            )}

            <div className={styles.drawerActions}>
              <button
                type="button"
                className={styles.primary}
                onClick={download}
              >
                Download audit file
              </button>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => window.print()}
              >
                Print or save as PDF
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
