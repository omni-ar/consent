import type { CellView } from "./LegalClock";
import styles from "./RequestsList.module.css";

export interface RequestRow {
  requestId: string;
  href: string;
  type: string;
  latestStage: string;
  status: string;
  late: boolean;
  cells: Pick<CellView, "day" | "state" | "isDeadline">[];
}

interface Props {
  title: string;
  lede: string;
  columns: { request: string; type: string; stage: string; clock: string };
  rows: RequestRow[];
}

/**
 * "Your requests": a register of the person's rights requests. Each row
 * carries a miniature of its legal clock (the same ribbon, one tick per day)
 * and links to the full tracker.
 */
export function RequestsList({ title, lede, columns, rows }: Props) {
  return (
    <section
      id="requests"
      className={styles.requests}
      aria-labelledby="requests-title"
    >
      <h2 id="requests-title" className={styles.title}>
        {title}
      </h2>
      <p className={styles.lede}>{lede}</p>
      <div className={styles.columns} aria-hidden="true">
        <span>{columns.request}</span>
        <span>{columns.type}</span>
        <span>{columns.stage}</span>
        <span>{columns.clock}</span>
      </div>
      <ul className={styles.list}>
        {rows.map((r) => (
          <li key={r.requestId}>
            <a className={styles.row} href={r.href}>
              <span className={styles.id} translate="no">
                {r.requestId}
              </span>
              <span className={styles.type}>{r.type}</span>
              <span className={styles.stage}>{r.latestStage}</span>
              <span className={styles.clock}>
                <span className={styles.status} data-late={r.late || undefined}>
                  {r.status}
                </span>
                <span className={styles.ribbon} aria-hidden="true">
                  {r.cells.map((c) => (
                    <i
                      key={c.day}
                      data-state={c.state}
                      data-deadline={c.isDeadline || undefined}
                    />
                  ))}
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
