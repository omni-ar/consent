import { ConsentEvent } from "@consent/contracts";
import { describe, expect, it } from "vitest";
import { currentConsent } from "./consent-state";
import seed from "./fixtures/seed-events.json";

const events = seed.events.map((e) => ConsentEvent.parse(e));
const ids = ["consultations", "reminders", "analytics", "marketing"];

describe("currentConsent", () => {
  it("never assumes consent for a purpose with no events", () => {
    expect(currentConsent(ids, events).marketing).toEqual({
      given: false,
      lastAction: null,
      at: null,
    });
  });

  it("uses the latest event by seq, whatever order they arrive in", () => {
    const first = events[2]!;
    const withdraw = {
      ...first,
      seq: 3,
      action: "withdraw" as const,
      occurredAt: "2026-12-06T10:00:00.000Z",
    };
    const state = currentConsent(ids, [withdraw, ...events]);
    expect(state.analytics).toEqual({
      given: false,
      lastAction: "withdraw",
      at: "2026-12-06T10:00:00.000Z",
    });
    expect(state.consultations?.given).toBe(true);
  });

  it("ignores events for purposes not in the notice", () => {
    const stray = { ...events[0]!, purposeId: "retired-purpose", seq: 9 };
    expect(Object.keys(currentConsent(ids, [stray]))).toEqual(ids);
  });
});
