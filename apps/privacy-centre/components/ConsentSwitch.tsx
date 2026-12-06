"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import { STEP, atRest, stepSpring, type SpringState } from "../lib/spring";
import styles from "./ConsentSwitch.module.css";

/** Thumb travel in px (56 px track, 24 px thumb, 4 px inset). */
const TRAVEL = 24;
/** Pointer movement before a press becomes a drag. */
const DRAG_SLOP = 4;
/** How far past either end a drag can pull, with resistance. */
const OVERPULL = 3;

interface Props {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  /** id of the element that names the switch (the purpose's heading). */
  labelledBy: string;
  /** id of the element that states its current state in words. */
  describedBy?: string;
}

interface Sim {
  s: SpringState;
  target: number;
  raf: number;
  last: number;
  acc: number;
  /** Pointer state. */
  pointerId: number | null;
  startClientX: number;
  startX: number;
  dragging: boolean;
  lastMoveX: number;
  lastMoveT: number;
  /** A drag that commits also fires a click; ignore clicks until this time. */
  suppressClickUntil: number;
}

/**
 * The consent rocker (DESIGN.md §7.1). A physical switch with travel and a
 * sprung detent: drag past halfway to commit, release early and it springs
 * back; a tap, click, Space or Enter toggles with the same spring. Withdraw is
 * the exact same gesture as grant.
 *
 * The spring writes CSS custom properties on the button each frame, so React
 * never re-renders mid-motion, and the loop sleeps when the thumb is still.
 */
export function ConsentSwitch({
  checked,
  onCheckedChange,
  labelledBy,
  describedBy,
}: Props) {
  const ref = useRef<HTMLButtonElement>(null);
  const sim = useRef<Sim>({
    s: { x: checked ? TRAVEL : 0, v: 0 },
    target: checked ? TRAVEL : 0,
    raf: 0,
    last: 0,
    acc: 0,
    pointerId: null,
    startClientX: 0,
    startX: 0,
    dragging: false,
    lastMoveX: 0,
    lastMoveT: 0,
    suppressClickUntil: 0,
  });

  function paint() {
    const el = ref.current;
    if (!el) return;
    const { x, v } = sim.current.s;
    const p = Math.min(1, Math.max(0, x / TRAVEL));
    // Stretch slightly along the direction of travel: weight, not decoration.
    const stretch = 1 + Math.min(Math.abs(v) / 3000, 0.1);
    el.style.setProperty("--x", `${x.toFixed(2)}px`);
    el.style.setProperty("--p", p.toFixed(3));
    el.style.setProperty("--sx", stretch.toFixed(3));
  }

  function frame(now: number) {
    const m = sim.current;
    // Clamp long frames (a background tab) so the spring never explodes.
    m.acc += Math.min((now - m.last) / 1000, 1 / 30);
    m.last = now;
    while (m.acc >= STEP) {
      m.s = stepSpring(m.s, m.target);
      m.acc -= STEP;
    }
    if (atRest(m.s, m.target)) {
      m.s = { x: m.target, v: 0 };
      m.raf = 0;
      paint();
      return;
    }
    paint();
    m.raf = requestAnimationFrame(frame);
  }

  function settle(target: number) {
    const m = sim.current;
    m.target = target;
    if (prefersReducedMotion()) {
      cancelAnimationFrame(m.raf);
      m.raf = 0;
      m.s = { x: target, v: 0 };
      paint();
      return;
    }
    if (m.raf === 0) {
      m.last = performance.now();
      m.acc = 0;
      m.raf = requestAnimationFrame(frame);
    }
  }

  // Follow the committed state (from a drag, a click or the keyboard).
  useEffect(() => {
    // settle reads refs only, so this re-runs solely when the committed state changes.
    if (sim.current.pointerId === null) settle(checked ? TRAVEL : 0);
  }, [checked]);

  useEffect(() => () => cancelAnimationFrame(sim.current.raf), []);

  function onPointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0 || sim.current.pointerId !== null) return;
    const m = sim.current;
    m.pointerId = e.pointerId;
    m.startClientX = e.clientX;
    m.startX = m.s.x;
    m.dragging = false;
    m.lastMoveX = m.s.x;
    m.lastMoveT = e.timeStamp;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.dataset.pressed = "";
  }

  function onPointerMove(e: PointerEvent<HTMLButtonElement>) {
    const m = sim.current;
    if (m.pointerId !== e.pointerId) return;
    const dx = e.clientX - m.startClientX;
    if (!m.dragging && Math.abs(dx) < DRAG_SLOP) return;
    if (!m.dragging) {
      m.dragging = true;
      cancelAnimationFrame(m.raf);
      m.raf = 0;
    }
    let x = m.startX + dx;
    // Resist past the ends, like a real detent.
    if (x < 0) x = -Math.min(OVERPULL, -x * 0.15);
    if (x > TRAVEL) x = TRAVEL + Math.min(OVERPULL, (x - TRAVEL) * 0.15);
    const dt = Math.max((e.timeStamp - m.lastMoveT) / 1000, 1 / 240);
    m.s = { x, v: (x - m.lastMoveX) / dt };
    m.lastMoveX = x;
    m.lastMoveT = e.timeStamp;
    paint();
  }

  function endPointer(e: PointerEvent<HTMLButtonElement>, cancelled: boolean) {
    const m = sim.current;
    if (m.pointerId !== e.pointerId) return;
    m.pointerId = null;
    delete e.currentTarget.dataset.pressed;
    if (!m.dragging) return; // a plain press: the click handler toggles.
    m.dragging = false;
    m.suppressClickUntil = performance.now() + 250;
    const next = cancelled ? checked : m.s.x > TRAVEL / 2;
    settle(next ? TRAVEL : 0);
    if (next !== checked) onCheckedChange(next);
  }

  function onClick() {
    if (performance.now() < sim.current.suppressClickUntil) return;
    onCheckedChange(!checked);
  }

  return (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      data-checked={checked}
      className={styles.switch}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endPointer(e, false)}
      onPointerCancel={(e) => endPointer(e, true)}
      onLostPointerCapture={(e) => endPointer(e, true)}
    >
      <span className={styles.track} aria-hidden="true">
        <span className={styles.fill} />
        <span className={styles.thumb}>
          <svg className={styles.mark} viewBox="0 0 12 12" aria-hidden="true">
            <path className={styles.off} d="M3 6h6" />
            <path className={styles.on} d="M2.5 6.2 5 8.6l4.6-5" />
          </svg>
        </span>
      </span>
    </button>
  );
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
