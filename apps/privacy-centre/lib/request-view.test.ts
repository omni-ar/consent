import { describe, expect, it } from "vitest";
import { findRequest, sampleRequests } from "./fixtures/requests";
import { requestView } from "./request-view";

const now = new Date("2026-12-09T09:00:00.000Z");
const requests = sampleRequests(now, 86_400);
const erasure = findRequest(requests, "RQ-2611-0042")!;
const grievance = findRequest(requests, "RQ-2612-0007")!;

describe("requestView", () => {
  it("states a closed partial erasure from its real outcome", () => {
    const v = requestView(erasure, now, "en");
    expect(v.statement).toBe(
      "We erased 3 kinds of your data. We have to keep 1 for now.",
    );
    expect(v.status).toBe("Closed on day 9 of 30");
    expect(v.stamps.every((s) => s.done)).toBe(true);
    expect(v.cells.filter((c) => c.state === "unused")).toHaveLength(21);
    expect(v.cells).toHaveLength(31);
  });

  it("states an open complaint with its day and due date", () => {
    const v = requestView(grievance, now, "en");
    expect(v.statement).toMatch(
      /^We’re on day 3 of 30\. You’ll hear from us by /,
    );
    expect(v.status).toBe("28 of 30 days left");
    expect(v.stamps.map((s) => s.done)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(v.stamps[3]?.detail).toBe("Not yet");
    expect(v.cells.find((c) => c.state === "today")?.day).toBe(3);
    // The receipt-day stamp carries only its date; later ones their day.
    expect(v.stamps[0]?.detail).not.toMatch(/Day/);
    expect(v.stamps[2]?.detail).toMatch(/· Day 1$/);
  });

  it("explains the grievance period with the Rule 14(3) cap, and the others as commitments", () => {
    expect(requestView(grievance, now, "en").periodNote).toMatch(
      /Rule 14\(3\)/,
    );
    expect(requestView(erasure, now, "en").periodNote).toMatch(
      /not a number set by law/,
    );
  });

  it("gives the due date as the last day of the period, the day the seal is on", () => {
    const v = requestView(grievance, now, "en");
    const sealed = v.cells.find((c) => c.isDeadline)!;
    // Received just after midnight IST on 6 Dec: day 30 is 5 Jan.
    expect(sealed.num).toBe("5");
    expect(v.due).toBe("Answer due by 5 Jan 2027");
  });

  it("labels the month where it starts and marks the deadline cell", () => {
    const v = requestView(grievance, now, "en");
    expect(v.cells[0]?.month).toBeTruthy();
    expect(v.cells.filter((c) => c.month).length).toBeGreaterThanOrEqual(2);
    expect(v.cells[30]?.isDeadline).toBe(true);
  });

  it("switches to legal-day numbers and says so in simulated time", () => {
    const fast = sampleRequests(now, 60);
    const v = requestView(findRequest(fast, "RQ-2612-0007")!, now, "en");
    expect(v.simulated).toBe("Simulated time: 1 day = 60 s");
    expect(v.cells.map((c) => c.num).slice(0, 3)).toEqual(["0", "1", "2"]);
    expect(v.cells.every((c) => c.month === null)).toBe(true);
  });

  it("renders the same facts in Hindi", () => {
    const v = requestView(grievance, now, "hi");
    expect(v.status).toBe("30 में से 28 दिन बाकी");
    expect(v.title).toBe("आपकी शिकायत");
    expect(v.periodNote).toMatch(/नियम 14\(3\)/);
  });
});
