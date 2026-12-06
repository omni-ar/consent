import { describe, expect, it } from "vitest";
import { STEP, atRest, stepSpring, type SpringState } from "./spring";

function run(from: number, to: number, maxSteps = 600) {
  let s: SpringState = { x: from, v: 0 };
  let peak = from;
  let steps = 0;
  while (!atRest(s, to) && steps < maxSteps) {
    s = stepSpring(s, to);
    peak = to > from ? Math.max(peak, s.x) : Math.min(peak, s.x);
    steps++;
  }
  return { s, overshoot: Math.abs(peak - to), seconds: steps * STEP };
}

describe("switch spring", () => {
  it("overshoots the 24 px travel by 1–2 px, the haptic-like settle", () => {
    const { overshoot } = run(0, 24);
    expect(overshoot).toBeGreaterThanOrEqual(1);
    expect(overshoot).toBeLessThanOrEqual(2);
  });

  it("behaves the same in both directions (withdraw feels like grant)", () => {
    expect(run(24, 0).overshoot).toBeCloseTo(run(0, 24).overshoot, 6);
  });

  it("comes to rest within half a second so the loop can sleep", () => {
    const { seconds } = run(0, 24);
    expect(seconds).toBeLessThan(0.5);
  });

  it("springs back from a drag released before halfway", () => {
    const { s } = run(10, 0);
    expect(atRest(s, 0)).toBe(true);
  });
});
