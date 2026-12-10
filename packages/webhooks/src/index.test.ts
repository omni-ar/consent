import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  IdempotencyCache,
  newWebhookSecret,
  signPayload,
  verifyPayload,
} from "./index";

const secret = "whsec_test_secret";
const body = JSON.stringify({ requestId: "RQ-2611-0042", type: "erasure" });
const now = 1_765_000_000;

describe("webhook signatures", () => {
  it("matches the documented scheme: HMAC-SHA256(secret, t.body)", () => {
    const header = signPayload(secret, body, now);
    const expected = createHmac("sha256", secret)
      .update(`${now}.${body}`)
      .digest("hex");
    expect(header).toBe(`t=${now},v1=${expected}`);
  });

  it("accepts a fresh, correctly signed request", () => {
    expect(
      verifyPayload(secret, body, signPayload(secret, body, now), {
        nowSeconds: now + 10,
      }),
    ).toEqual({
      ok: true,
      timestamp: now,
    });
  });

  it("rejects a changed body, a wrong secret and a missing header", () => {
    const header = signPayload(secret, body, now);
    expect(
      verifyPayload(secret, body + " ", header, { nowSeconds: now }),
    ).toMatchObject({ reason: "signature-mismatch" });
    expect(
      verifyPayload("other", body, header, { nowSeconds: now }),
    ).toMatchObject({ reason: "signature-mismatch" });
    expect(
      verifyPayload(secret, body, undefined, { nowSeconds: now }),
    ).toMatchObject({ reason: "missing-header" });
  });

  it("rejects a replay older than 5 minutes, and one from the future", () => {
    const header = signPayload(secret, body, now);
    expect(
      verifyPayload(secret, body, header, { nowSeconds: now + 301 }),
    ).toMatchObject({ reason: "timestamp-out-of-tolerance" });
    expect(
      verifyPayload(secret, body, header, { nowSeconds: now - 301 }),
    ).toMatchObject({ reason: "timestamp-out-of-tolerance" });
  });

  it("refuses malformed headers without throwing", () => {
    for (const h of [
      "",
      "t=abc,v1=00",
      "v1=" + "a".repeat(64),
      "t=1",
      "t=1,v1=xyz",
      "garbage",
    ]) {
      expect(verifyPayload(secret, body, h, { nowSeconds: now }).ok).toBe(
        false,
      );
    }
  });

  it("accepts the previous secret during a rotation", () => {
    const header = signPayload("old-secret", body, now);
    expect(
      verifyPayload(["new-secret", "old-secret"], body, header, {
        nowSeconds: now,
      }).ok,
    ).toBe(true);
  });

  it("does not let a timestamp be swapped onto another signature", () => {
    const header = signPayload(secret, body, now);
    const sig = header.split("v1=")[1];
    const forged = `t=${now + 100},v1=${sig}`;
    expect(
      verifyPayload(secret, body, forged, { nowSeconds: now + 100 }),
    ).toMatchObject({ reason: "signature-mismatch" });
  });

  it("generates unique, prefixed secrets", () => {
    const a = newWebhookSecret();
    expect(a).toMatch(/^whsec_[A-Za-z0-9_-]{43}$/);
    expect(newWebhookSecret()).not.toBe(a);
  });
});

describe("IdempotencyCache", () => {
  it("does the work once per request id, then forgets after the TTL", () => {
    const cache = new IdempotencyCache(1000);
    expect(cache.firstTime("RQ-1", 0)).toBe(true);
    expect(cache.firstTime("RQ-1", 500)).toBe(false);
    expect(cache.firstTime("RQ-1", 1601)).toBe(true);
  });
});
