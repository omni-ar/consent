import styles from "./ErasedKept.module.css";

export interface ErasedView {
  label: string;
  when: string;
}

export interface KeptView {
  label: string;
  basis: string;
  eraseBy: string;
}

interface Props {
  title: string;
  erasedTitle: string;
  keptTitle: string;
  erased: ErasedView[];
  kept: KeptView[];
}

/**
 * The partial-erasure result (DESIGN.md §7.6): erased items struck through,
 * with when; kept items in ink with the legal basis and the date they go.
 * Two columns from 768px, stacked below.
 */
export function ErasedKept({
  title,
  erasedTitle,
  keptTitle,
  erased,
  kept,
}: Props) {
  return (
    <section className={styles.outcome} aria-labelledby="outcome-title">
      <h2 id="outcome-title" className={styles.title}>
        {title}
      </h2>
      <div className={styles.columns}>
        <div>
          <h3 className={styles.colTitle}>
            {erasedTitle}
            <span className={styles.count}>· {erased.length}</span>
          </h3>
          <ul className={styles.list}>
            {erased.map((e) => (
              <li key={e.label} className={styles.erased}>
                <span className={styles.label}>{e.label}</span>
                <span className={styles.meta}>{e.when}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className={styles.colTitle}>
            {keptTitle}
            <span className={styles.count}>· {kept.length}</span>
          </h3>
          <ul className={styles.list}>
            {kept.map((k) => (
              <li key={k.label} className={styles.kept}>
                <span className={styles.label}>{k.label}</span>
                <span className={styles.basis}>{k.basis}</span>
                <span className={styles.eraseBy}>{k.eraseBy}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
