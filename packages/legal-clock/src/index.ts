/**
 * The legal clock (journey.md D18): pure deadline maths with an injected
 * "now", so every rule here is unit-tested without timers or AWS.
 *
 * Definitions (stated once, used everywhere):
 * - A **legal day** is `legalDaySeconds` long: 86 400 in real life, e.g. 60 in
 *   a time-compressed demo (LEGAL_DAY_SECONDS).
 * - **Real time counts calendar days in India time (IST, no daylight saving),
 *   excluding the day the request arrived**, the usual reading of "within N
 *   days" (General Clauses Act, 1897, s.9: the first day is excluded).
 *   VERIFY with counsel before relying on it for a real deadline.
 *   - Day 0 is the day of receipt; day 1 is the next calendar day.
 *   - The deadline is the end of day `periodDays` (midnight IST after it).
 * - **Compressed time** has no calendar, so day 0 starts at the moment of
 *   receipt and each day is `legalDaySeconds` long.
 * - **Days left** counts today: on day 12 of a 30-day period, 19 days are
 *   left; on the day of receipt, all 30 are.
 * - A request that is closed stops its clock on the day it closed.
 *
 * The period itself comes from the fiduciary's published response periods
 * (packages/contracts, rights.ts); this module never chooses one.
 */

export const REAL_DAY_SECONDS = 86_400;
/** India Standard Time is UTC+5:30 all year. */
export const IST_OFFSET_MS = 5.5 * 3_600_000;

export interface ClockInput {
  receivedAt: string;
  periodDays: number;
  legalDaySeconds: number;
  /** When the request closed, if it has. */
  closedAt?: string | null | undefined;
}

export interface ClockState {
  deadlineAt: string;
  /** The day the request is on now (or closed on): 0 = the day it arrived. */
  dayIndex: number;
  /** The same, for people: never below 1 ("day 1 of 30"). */
  dayNumber: number;
  /** Whole days remaining including today; 0 once the deadline has passed. */
  daysLeft: number;
  closed: boolean;
  /** Closed after the deadline, or still open past it. */
  overdue: boolean;
  /** Days past the deadline (open requests), counting the current day. */
  daysOverdue: number;
  /** True when one legal day is not a calendar day (a compressed demo). */
  simulated: boolean;
}

export type CellState = "past" | "today" | "future" | "closed" | "unused";

export interface DayCell {
  /** 0 = the day of receipt, then 1, 2, … */
  day: number;
  startsAt: string;
  state: CellState;
  isDeadline: boolean;
  /** Stages that happened on this day, in order. */
  stages: string[];
}

function unit(input: ClockInput): number {
  if (!Number.isInteger(input.legalDaySeconds) || input.legalDaySeconds <= 0) {
    throw new RangeError("legalDaySeconds must be a positive integer");
  }
  if (!Number.isInteger(input.periodDays) || input.periodDays < 1) {
    throw new RangeError("periodDays must be a positive integer");
  }
  return input.legalDaySeconds * 1000;
}

/** Start of day 0: midnight IST on the day of receipt, or receipt itself in compressed time. */
export function originOf(input: ClockInput): number {
  const L = unit(input);
  const t = Date.parse(input.receivedAt);
  if (input.legalDaySeconds !== REAL_DAY_SECONDS) return t;
  return Math.floor((t + IST_OFFSET_MS) / L) * L - IST_OFFSET_MS;
}

/** The end of day `periodDays`. */
export function deadlineAt(input: ClockInput): string {
  return new Date(
    originOf(input) + (input.periodDays + 1) * unit(input),
  ).toISOString();
}

/** The day an instant falls on: 0 = the day of receipt, negative = before it. */
export function dayOf(input: ClockInput, instant: string | Date): number {
  const t =
    typeof instant === "string" ? Date.parse(instant) : instant.getTime();
  return Math.floor((t - originOf(input)) / unit(input));
}

export function clockState(input: ClockInput, now: Date): ClockState {
  const L = unit(input);
  const deadline = Date.parse(deadlineAt(input));
  const closed = Boolean(input.closedAt);
  const stopAt = closed ? Date.parse(input.closedAt as string) : now.getTime();
  const dayIndex = Math.max(0, dayOf(input, new Date(stopAt)));
  const late = stopAt >= deadline;
  return {
    deadlineAt: new Date(deadline).toISOString(),
    dayIndex,
    dayNumber: Math.max(1, dayIndex),
    daysLeft: late
      ? 0
      : Math.min(input.periodDays, input.periodDays - dayIndex + 1),
    closed,
    overdue: late,
    daysOverdue: late && !closed ? Math.floor((stopAt - deadline) / L) + 1 : 0,
    simulated: input.legalDaySeconds !== REAL_DAY_SECONDS,
  };
}

/**
 * One cell per day for the day strip: the day of receipt, the full period,
 * and any days past the deadline that an open (or late-closed) request used.
 */
export function dayCells(
  input: ClockInput,
  stages: readonly { stage: string; at: string }[],
  now: Date,
): DayCell[] {
  const L = unit(input);
  const state = clockState(input, now);
  const last = Math.max(input.periodDays, state.dayIndex);
  const origin = originOf(input);
  const cells: DayCell[] = [];
  for (let day = 0; day <= last; day++) {
    const k = state.dayIndex;
    let s: CellState;
    if (state.closed) {
      s = day < k ? "past" : day === k ? "closed" : "unused";
    } else {
      s = day < k ? "past" : day === k ? "today" : "future";
    }
    cells.push({
      day,
      startsAt: new Date(origin + day * L).toISOString(),
      state: s,
      isDeadline: day === input.periodDays,
      stages: stages
        .filter((x) => dayOf(input, x.at) === day)
        .map((x) => x.stage),
    });
  }
  return cells;
}
