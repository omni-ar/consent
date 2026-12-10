"use client";

import { heartbeatState, type Heartbeat } from "@consent/contracts";
import { useEffect, useRef, useState } from "react";
import styles from "./console.module.css";

const HOUR = 3_600_000;
const TIME = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

/** "none": before the first heartbeat ever (a new data plane), not a failure. */
type Beat = "healthy" | "degraded" | "down" | "missing" | "none";

/** One slot per hour for the last 24 hours, newest last; an hour with no heartbeat is "missing". */
export function beatsFrom(heartbeats: Heartbeat[], now: number): Beat[] {
  const beats: Beat[] = [];
  const first = Math.min(...heartbeats.map((h) => Date.parse(h.at)));
  for (let i = 23; i >= 0; i--) {
    const from = now - (i + 1) * HOUR;
    const to = now - i * HOUR;
    const inSlot = heartbeats.filter((h) => {
      const t = Date.parse(h.at);
      return t > from && t <= to;
    });
    const worst = inSlot
      .map((h) => heartbeatState(h))
      .sort((a, b) => rank(b) - rank(a))[0];
    // Silence after the first heartbeat is a failure; before it, there was nothing yet.
    beats.push(worst ?? (to < first ? "none" : "missing"));
  }
  return beats;
}

function rank(s: Beat): number {
  return { none: -1, healthy: 0, degraded: 1, down: 2, missing: 3 }[s];
}

/** The ECG path for one hour-slot, in a 0..1 box. */
function beatShape(b: Beat, seed: number): [number, number][] {
  const base = 0.62;
  // Flat: down, silent, or nothing yet (the colour tells which).
  if (b === "down" || b === "missing" || b === "none")
    return [
      [0, base],
      [1, base],
    ];
  if (b === "healthy") {
    return [
      [0, base],
      [0.3, base],
      [0.36, base - 0.08],
      [0.42, base],
      [0.47, base + 0.05],
      [0.5, 0.08],
      [0.54, base + 0.16],
      [0.58, base],
      [0.72, base - 0.12],
      [0.8, base],
      [1, base],
    ];
  }
  // Degraded: irregular timing and amplitude.
  const jitter = (seed % 7) / 30;
  return [
    [0, base],
    [0.2 + jitter, base],
    [0.26 + jitter, base - 0.3],
    [0.31 + jitter, base + 0.2],
    [0.36 + jitter, base],
    [0.62, base - 0.06],
    [0.66, 0.3],
    [0.7, base + 0.1],
    [0.74, base],
    [1, base],
  ];
}

/**
 * The vital-signs monitor (DESIGN.md §7.9): the data plane's hourly self-test
 * history, drawn as an ECG trace on canvas. A steady rhythm when every check
 * passes, arrhythmia when some fail, a flatline when it's down or silent. A
 * text summary always sits beside it; the alarm tone is off unless switched on.
 */
export function VitalSigns({ heartbeats }: { heartbeats: Heartbeat[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sweep = useRef<HTMLDivElement>(null);
  const [sound, setSound] = useState(false);
  const now = Date.now();
  const beats = beatsFrom(heartbeats, now);
  const latest = heartbeats[0];
  const state: Beat =
    !latest || now - Date.parse(latest.at) > 2 * HOUR
      ? "missing"
      : heartbeatState(latest);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const h = c.clientHeight;
    c.width = w * dpr;
    c.height = h * dpr;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    // Graph paper: faint hour lines.
    ctx.strokeStyle = "rgba(20,33,43,0.08)";
    ctx.lineWidth = 1;
    const slot = w / beats.length;
    for (let i = 0; i <= beats.length; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.round(i * slot) + 0.5, 0);
      ctx.lineTo(Math.round(i * slot) + 0.5, h);
      ctx.stroke();
    }
    // The trace, coloured by state per segment.
    beats.forEach((b, i) => {
      ctx.beginPath();
      // Dark-mode state colours (DESIGN.md §4); "none" is a faint baseline.
      ctx.strokeStyle =
        b === "healthy"
          ? "#5fb884"
          : b === "degraded"
            ? "#d9a040"
            : b === "none"
              ? "rgba(154,165,173,0.35)"
              : "#e0664b";
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      beatShape(b, i).forEach(([x, y], j) => {
        const px = i * slot + x * slot;
        const py = y * h;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    });
    // One sweep across, once: it shows the trace is live, then stops (≤ 2 s).
    if (
      sweep.current &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      sweep.current.animate(
        [{ transform: "translateX(0)" }, { transform: `translateX(${w}px)` }],
        {
          duration: 1600,
          easing: "linear",
        },
      );
    }
  }, [heartbeats]);

  useEffect(() => {
    if (!sound || (state !== "down" && state !== "missing")) return;
    // The flatline alarm: a short tone, only because the operator switched it on.
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    osc.frequency.value = 880;
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
    return () => void ctx.close();
  }, [sound, state]);

  const failing = latest?.checks.filter((c) => !c.ok) ?? [];
  const summary =
    state === "missing"
      ? latest
        ? `No heartbeat since ${TIME.format(new Date(latest.at))} IST`
        : "No heartbeat received yet"
      : state === "healthy"
        ? `Last heartbeat ${TIME.format(new Date(latest!.at))} IST · all ${latest!.checks.length} checks passed`
        : `Last heartbeat ${TIME.format(new Date(latest!.at))} IST · failing: ${failing.map((c) => `${c.name}${c.detail ? ` (${c.detail})` : ""}`).join(", ")}`;

  return (
    <section
      className={styles.vitals}
      aria-labelledby="vitals-title"
      data-state={state}
    >
      <div className={styles.vitalsHead}>
        <h2 id="vitals-title" className={styles.h2}>
          Integration health
        </h2>
        <button
          type="button"
          className={styles.link}
          aria-pressed={sound}
          onClick={() => setSound((s) => !s)}
        >
          {sound ? "Alarm sound on" : "Alarm sound off"}
        </button>
      </div>
      <div className={styles.monitor}>
        <canvas ref={canvas} className={styles.ecg} aria-hidden="true" />
        <div ref={sweep} className={styles.sweep} aria-hidden="true" />
      </div>
      <p className={styles.summary} role="status">
        <span className={styles.dot} aria-hidden="true" />
        {summary}
      </p>
      <p className={styles.muted}>
        Last 24 hours, one beat per hourly self-test.
      </p>
    </section>
  );
}
