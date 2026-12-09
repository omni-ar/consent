import { describe, expect, it } from "vitest";
import { ResponsePeriods, RightsRequest } from "./rights";

const at = (h: number) =>
  new Date(Date.UTC(2026, 10, 20, 4, 30) + h * 3600_000).toISOString();

const base = {
  tenantId: "nimbus-care",
  principalId: "p_7KQ2M9",
  requestId: "RQ-2611-0042",
  type: "erasure" as const,
  receivedAt: at(0),
  periodDays: 30,
  legalDaySeconds: 86400,
  stages: [
    { stage: "received" as const, at: at(0) },
    { stage: "verified" as const, at: at(1) },
  ],
};

describe("ResponsePeriods", () => {
  it("accepts a grievance period up to 90 days (Rule 14(3))", () => {
    expect(
      ResponsePeriods.safeParse({
        access: 30,
        correction: 30,
        erasure: 30,
        grievance: 90,
      }).success,
    ).toBe(true);
  });

  it("refuses a grievance period over 90 days", () => {
    const r = ResponsePeriods.safeParse({
      access: 30,
      correction: 30,
      erasure: 30,
      grievance: 91,
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/Rule 14\(3\)/);
  });

  it("leaves access, correction and erasure to the fiduciary's own commitment", () => {
    expect(
      ResponsePeriods.safeParse({
        access: 120,
        correction: 120,
        erasure: 120,
        grievance: 30,
      }).success,
    ).toBe(true);
  });
});

describe("RightsRequest", () => {
  it("accepts a well-formed request", () => {
    expect(RightsRequest.safeParse(base).success).toBe(true);
  });

  it("refuses a grievance request whose period exceeds 90 days", () => {
    expect(
      RightsRequest.safeParse({ ...base, type: "grievance", periodDays: 120 })
        .success,
    ).toBe(false);
  });

  it("refuses stages out of order, repeated, or going back in time", () => {
    const swapped = {
      ...base,
      stages: [
        base.stages[0],
        { stage: "evidence", at: at(2) },
        { stage: "verified", at: at(3) },
      ],
    };
    expect(RightsRequest.safeParse(swapped).success).toBe(false);
    const backwards = {
      ...base,
      stages: [base.stages[0], { stage: "verified", at: at(-1) }],
    };
    expect(RightsRequest.safeParse(backwards).success).toBe(false);
  });

  it("requires the first stage to be received, at receivedAt", () => {
    expect(
      RightsRequest.safeParse({
        ...base,
        stages: [{ stage: "verified", at: at(0) }],
      }).success,
    ).toBe(false);
    expect(
      RightsRequest.safeParse({ ...base, receivedAt: at(5) }).success,
    ).toBe(false);
  });

  it("allows an erased/retained outcome only on erasure", () => {
    const outcome = { erased: [], retained: [] };
    expect(RightsRequest.safeParse({ ...base, outcome }).success).toBe(true);
    expect(
      RightsRequest.safeParse({ ...base, type: "access", outcome }).success,
    ).toBe(false);
  });
});
