import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Signed webhooks (journey.md §13), Stripe-style:
 *
 *   Consent-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>
 *
 * The receiver recomputes the HMAC over the exact raw body, compares in
 * constant time, and rejects anything older than the tolerance (5 minutes),
 * so a captured request can't be replayed later. Several `v1=` values are
 * accepted during a secret rotation. The same scheme signs the handler's
 * evidence callback back to us, with the handler's own secret.
 */

export const SIGNATURE_HEADER = "consent-signature";
export const REQUEST_ID_HEADER = "consent-request-id";
export const DEFAULT_TOLERANCE_SECONDS = 300;

export type VerifyFailure =
  | "missing-header"
  | "malformed-header"
  | "timestamp-out-of-tolerance"
  | "signature-mismatch";

export type VerifyResult =
  { ok: true; timestamp: number } | { ok: false; reason: VerifyFailure };

function hmacHex(secret: string, timestamp: number, rawBody: string): string {
  return createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
}

/** The header value for `rawBody`, signed now (or at an injected time). */
export function signPayload(
  secret: string,
  rawBody: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): string {
  if (!secret) throw new Error("webhook secret is empty");
  return `t=${nowSeconds},v1=${hmacHex(secret, nowSeconds, rawBody)}`;
}

function parseHeader(header: string): { t: number; v1: string[] } | null {
  let t: number | null = null;
  const v1: string[] = [];
  for (const part of header.split(",")) {
    const [k, v] = part.trim().split("=", 2);
    if (!k || v === undefined) return null;
    if (k === "t") {
      if (!/^\d{1,12}$/.test(v)) return null;
      t = Number(v);
    } else if (k === "v1") {
      if (!/^[0-9a-f]{64}$/.test(v)) return null;
      v1.push(v);
    }
  }
  return t === null || v1.length === 0 ? null : { t, v1 };
}

/**
 * Verifies a signed request. `secrets` may hold the current and the previous
 * secret during a rotation. Never throws for bad input: returns why it failed.
 */
export function verifyPayload(
  secrets: string | readonly string[],
  rawBody: string,
  header: string | null | undefined,
  options: { nowSeconds?: number; toleranceSeconds?: number } = {},
): VerifyResult {
  if (!header) return { ok: false, reason: "missing-header" };
  const parsed = parseHeader(header);
  if (!parsed) return { ok: false, reason: "malformed-header" };
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = options.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  if (Math.abs(now - parsed.t) > tolerance) {
    return { ok: false, reason: "timestamp-out-of-tolerance" };
  }
  const list = (typeof secrets === "string" ? [secrets] : secrets).filter(
    Boolean,
  );
  for (const secret of list) {
    const expected = Buffer.from(hmacHex(secret, parsed.t, rawBody), "hex");
    for (const candidate of parsed.v1) {
      const given = Buffer.from(candidate, "hex");
      if (
        given.length === expected.length &&
        timingSafeEqual(given, expected)
      ) {
        return { ok: true, timestamp: parsed.t };
      }
    }
  }
  return { ok: false, reason: "signature-mismatch" };
}

/** A new random webhook secret: 32 bytes, prefixed so it's recognisable in a leak scan. */
export function newWebhookSecret(): string {
  return `whsec_${randomBytes(32).toString("base64url")}`;
}

/**
 * Remembers request ids seen recently, so a retried delivery is acknowledged
 * without doing the work twice. Handlers in production keep this in their own
 * database; this in-memory version is for the demo clinic and tests.
 */
export class IdempotencyCache {
  private readonly seen = new Map<string, number>();
  constructor(private readonly ttlMs = DEFAULT_TOLERANCE_SECONDS * 2 * 1000) {}

  /** True the first time an id is seen within the TTL. */
  firstTime(id: string, nowMs: number = Date.now()): boolean {
    for (const [k, at] of this.seen)
      if (nowMs - at > this.ttlMs) this.seen.delete(k);
    if (this.seen.has(id)) return false;
    this.seen.set(id, nowMs);
    return true;
  }
}
