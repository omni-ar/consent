import { describe, expect, it } from "vitest";
import {
  clockState,
  dayCells,
  dayOf,
  deadlineAt,
  originOf,
  type ClockInput,
} from "./index";

const DAY = 86_400_000;
const received = "2026-11-20T04:30:00.000Z"; // 10:00 am IST, Fri 20 Nov
const midnightIst20Nov = Date.parse("2026-11-19T18:30:00.000Z");
const real: ClockInput = {
  receivedAt: received,
  periodDays: 30,
  legalDaySeconds: 86_400,
};
/** A moment `days` after midnight IST on the day of receipt. */
const on = (days: number) => new Date(midnightIst20Nov + days * DAY);

describe("calendar days in IST, excluding the day of receipt", () => {
  it("day 0 starts at midnight IST on the day of receipt", () => {
    expect(originOf(real)).toBe(midnightIst20Nov);
  });

  it("the deadline is the end of day 30 (midnight IST after 20 Dec)", () => {
    expect(deadlineAt(real)).toBe("2026-12-20T18:30:00.000Z");
  });

  it("a request at 11:50 pm IST counts from that day; at 12:10 am, from the next", () => {
    const late = { ...real, receivedAt: "2026-11-20T18:20:00.000Z" }; // 11:50 pm IST 20 Nov
    const early = { ...real, receivedAt: "2026-11-20T18:40:00.000Z" }; // 12:10 am IST 21 Nov
    expect(deadlineAt(late)).toBe("2026-12-20T18:30:00.000Z");
    expect(deadlineAt(early)).toBe("2026-12-21T18:30:00.000Z");
  });

  it("numbers days by IST midnights, exactly at the boundaries", () => {
    expect(dayOf(real, received)).toBe(0);
    expect(dayOf(real, new Date(midnightIst20Nov + DAY - 1))).toBe(0);
    expect(dayOf(real, on(1))).toBe(1);
    expect(dayOf(real, new Date(midnightIst20Nov - 1))).toBe(-1);
  });
});

describe("compressed time (LEGAL_DAY_SECONDS=60)", () => {
  const fast = { ...real, legalDaySeconds: 60 };
  it("starts day 0 at receipt and runs period + 1 units", () => {
    expect(originOf(fast)).toBe(Date.parse(received));
    expect(deadlineAt(fast)).toBe(
      new Date(Date.parse(received) + 31 * 60_000).toISOString(),
    );
  });

  it("is flagged so the UI can say so", () => {
    expect(clockState(fast, new Date(received)).simulated).toBe(true);
    expect(clockState(real, new Date(received)).simulated).toBe(false);
  });
});

describe("clockState", () => {
  it("has all 30 days left on the day of receipt", () => {
    const s = clockState(real, new Date(received));
    expect(s).toMatchObject({
      dayIndex: 0,
      dayNumber: 1,
      daysLeft: 30,
      overdue: false,
    });
  });

  it("counts days left including today", () => {
    const s = clockState(real, on(11.5));
    expect(s.dayNumber).toBe(11);
    expect(s.daysLeft).toBe(20);
  });

  it("has 1 day left on the last day and 0 at the deadline", () => {
    expect(clockState(real, on(30.9)).daysLeft).toBe(1);
    const atDeadline = clockState(real, on(31));
    expect(atDeadline).toMatchObject({
      daysLeft: 0,
      overdue: true,
      daysOverdue: 1,
    });
  });

  it("counts days overdue for an open request", () => {
    expect(clockState(real, on(34.2)).daysOverdue).toBe(4);
  });

  it("stops the clock when the request closes", () => {
    const closed = { ...real, closedAt: on(9.25).toISOString() };
    expect(clockState(closed, on(40))).toMatchObject({
      closed: true,
      dayIndex: 9,
      daysLeft: 22,
      overdue: false,
      daysOverdue: 0,
    });
  });

  it("marks a request closed after its deadline as overdue", () => {
    const s = clockState({ ...real, closedAt: on(32).toISOString() }, on(40));
    expect(s.overdue).toBe(true);
    expect(s.daysOverdue).toBe(0);
  });

  it("refuses nonsense inputs instead of computing a wrong date", () => {
    expect(() => deadlineAt({ ...real, legalDaySeconds: 0 })).toThrow(
      RangeError,
    );
    expect(() => deadlineAt({ ...real, periodDays: 1.5 })).toThrow(RangeError);
  });
});

describe("dayCells", () => {
  const stages = [
    { stage: "received", at: received },
    {
      stage: "verified",
      at: new Date(Date.parse(received) + 3_600_000).toISOString(),
    },
    { stage: "sent", at: on(1.1).toISOString() },
  ];

  it("lays out the day of receipt plus the period, with today, deadline and stage days", () => {
    const cells = dayCells(real, stages, on(11.5));
    expect(cells).toHaveLength(31);
    expect(cells.filter((c) => c.state === "past")).toHaveLength(11);
    expect(cells[11]?.state).toBe("today");
    expect(cells[30]?.isDeadline).toBe(true);
    expect(cells[0]?.stages).toEqual(["received", "verified"]);
    expect(cells[1]?.stages).toEqual(["sent"]);
    expect(cells[1]?.startsAt).toBe(on(1).toISOString());
  });

  it("grows past the deadline for an overdue open request", () => {
    const cells = dayCells(real, stages, on(33.5));
    expect(cells).toHaveLength(34);
    expect(cells[33]?.state).toBe("today");
  });

  it("marks the closing day and leaves later days unused", () => {
    const cells = dayCells(
      { ...real, closedAt: on(9.25).toISOString() },
      stages,
      on(20),
    );
    expect(cells[9]?.state).toBe("closed");
    expect(cells[10]?.state).toBe("unused");
    expect(cells.filter((c) => c.state === "past")).toHaveLength(9);
  });
});
