/**
 * A damped spring stepped at a fixed rate (DESIGN.md §8: stiffness 420,
 * damping 26, mass 1, fixed step 1/120 s). Pure, so it can be tested without a
 * browser. Measured at this step: a 1.4 px overshoot on the switch's 24 px
 * travel (the "haptic-like settle" of §7.1), at rest in about 0.44 s.
 * Damping 28 overshot only 0.86 px, which reads as a plain slide.
 */
export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

export interface SpringState {
  /** Position, in px. */
  x: number;
  /** Velocity, in px per second. */
  v: number;
}

export const SPRING: SpringConfig = { stiffness: 420, damping: 26, mass: 1 };

export const STEP = 1 / 120;

/** One semi-implicit Euler step towards `target`. */
export function stepSpring(
  s: SpringState,
  target: number,
  cfg: SpringConfig = SPRING,
  dt: number = STEP,
): SpringState {
  const force = -cfg.stiffness * (s.x - target) - cfg.damping * s.v;
  const v = s.v + (force / cfg.mass) * dt;
  return { x: s.x + v * dt, v };
}

/** True once the spring is close enough to rest that the loop can sleep. */
export function atRest(s: SpringState, target: number): boolean {
  return Math.abs(s.x - target) < 0.05 && Math.abs(s.v) < 1;
}
