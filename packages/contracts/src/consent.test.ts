import { describe, expect, it } from "vitest";
import { ConsentEvent } from "./consent";

const valid = {
  tenantId: "nimbus-care",
  principalId: "p_01JF3Z",
  eventId: "01JF3Z8Q4M6V9K2T7R5N0B1C3D",
  seq: 0,
  purposeId: "consultations",
  action: "grant",
  noticeVersion: "v001",
  occurredAt: "2026-12-05T10:00:00.000Z",
  prevHash: "0".repeat(64),
  hash: "a".repeat(64),
  sig: "c2lnbmF0dXJl",
};

describe("ConsentEvent", () => {
  it("accepts a well-formed event", () => {
    expect(ConsentEvent.parse(valid)).toEqual(valid);
  });

  it("rejects an unknown action", () => {
    expect(ConsentEvent.safeParse({ ...valid, action: "maybe" }).success).toBe(
      false,
    );
  });

  it("rejects a hash that is not 64 lowercase hex chars", () => {
    expect(
      ConsentEvent.safeParse({ ...valid, hash: "A".repeat(64) }).success,
    ).toBe(false);
  });
});
