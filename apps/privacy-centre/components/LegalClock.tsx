"use client";

import type { CellState } from "@consent/legal-clock";
import { useEffect, useRef } from "react";
import styles from "./LegalClock.module.css";

export interface CellView {
  day: number;
  state: CellState;
  isDeadline: boolean;
  /** Stage labels stamped on this day. */
  stages: string[];
  /** Day of month in IST (or the legal day number in simulated time). */
  num: string;
  /** Month label where a month starts (and on the first cell). */
  month: string | null;
  /** Short weekday, empty in simulated time. */
  weekday: string;
}

interface Props {
  title: string;
  /** Read as the strip's accessible text: every fact the picture shows. */
  summary: string;
  regionLabel: string;
  cells: CellView[];
  legend: { past: string; today: string; deadline: string; stage: string };
  /** "Simulated time: 1 day = 60 s", shown whenever a day isn't 24 hours. */
  simulated: string | null;
  headline: string;
  due: string;
}

/**
 * The legal clock (DESIGN.md §7.4): a wall calendar torn into a ribbon. Days
 * gone fill with ink, today is outlined, the deadline carries a vermilion
 * seal, and the days a stage was stamped carry a small mark. Every fact is
 * also in text. Narrow screens scroll the strip inside its own box with
 * today in view; the page never scrolls sideways.
 */
export function LegalClock({
  title,
  summary,
  regionLabel,
  cells,
  legend,
  simulated,
  headline,
  due,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null);

  // Bring today (or the closing day) into view when the strip overflows.
  useEffect(() => {
    const el = scroller.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const current = el.querySelector<HTMLElement>(
      '[data-state="today"], [data-state="closed"]',
    );
    if (!current) return;
    el.scrollLeft =
      current.offsetLeft - el.clientWidth / 2 + current.offsetWidth / 2;
  }, []);

  return (
    <section className={styles.clock} aria-labelledby="clock-title">
      <div className={styles.head}>
        <h2 id="clock-title" className={styles.title}>
          {title}
        </h2>
        <p className={styles.headline}>
          <strong>{headline}</strong>
          <span className={styles.due}>{due}</span>
        </p>
      </div>

      {simulated ? <p className={styles.simulated}>{simulated}</p> : null}

      <div
        ref={scroller}
        className={styles.scroller}
        role="img"
        aria-label={`${regionLabel}. ${summary}`}
        tabIndex={0}
      >
        <ol className={styles.strip} aria-hidden="true">
          {cells.map((c) => (
            <li
              key={c.day}
              className={styles.cell}
              data-state={c.state}
              data-deadline={c.isDeadline || undefined}
            >
              <span className={styles.month}>{c.month ?? ""}</span>
              <span className={styles.weekday}>{c.weekday}</span>
              <span className={styles.num}>{c.num}</span>
              <span className={styles.marks}>
                {c.stages.map((s) => (
                  <i key={s} />
                ))}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <ul className={styles.legend} aria-hidden="true">
        <li data-key="past">{legend.past}</li>
        <li data-key="today">{legend.today}</li>
        <li data-key="deadline">{legend.deadline}</li>
        <li data-key="stage">{legend.stage}</li>
      </ul>
    </section>
  );
}
