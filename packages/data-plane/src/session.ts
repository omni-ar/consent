import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

/**
 * Citizen identity without storing who they are (journey.md §6.3, §12).
 *
 * - **Pseudonymous id.** `principalId = "p_" + HMAC(pepper, tenant|email)`
 *   (base32, 16 chars). The email is never stored; the same person always
 *   maps to the same id, and nobody without the pepper can reverse it.
 * - **One-time code** by email: 6 digits, stored only as an HMAC, valid
 *   10 minutes, at most 5 wrong tries, at most 3 sends per 15 minutes.
 * - **Session token:** `v1.<payload b64url>.<HMAC b64url>`, 30 minutes,
 *   bound to tenant and principal. Compared in constant time.
 */

export const OTP_TTL_MS = 10 * 60_000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_SEND_WINDOW_MS = 15 * 60_000;
export const OTP_MAX_SENDS = 3;
export const SESSION_TTL_MS = 30 * 60_000;

const B32 = "abcdefghijkmnpqrstuvwxyz23456789"; // no 0/o/1/l: reads safely aloud

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isPlausibleEmail(email: string): boolean {
  const e = normaliseEmail(email);
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}

function hmac(key: string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

export function emailHash(
  pepper: string,
  tenantId: string,
  email: string,
): string {
  return hmac(pepper, `email|${tenantId}|${normaliseEmail(email)}`).toString(
    "hex",
  );
}

/** An operator's pseudonymous id: same scheme, a different prefix and domain. */
export function operatorIdFor(
  pepper: string,
  tenantId: string,
  email: string,
): string {
  return principalIdFor(pepper, `${tenantId}|operator`, email).replace(
    /^p_/,
    "op_",
  );
}

export function principalIdFor(
  pepper: string,
  tenantId: string,
  email: string,
): string {
  const bytes = hmac(pepper, `principal|${tenantId}|${normaliseEmail(email)}`);
  let id = "";
  for (let i = 0; i < 16; i++) id += B32[bytes[i]! % 32];
  return `p_${id}`;
}

export function newOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function otpHash(
  pepper: string,
  emailHashHex: string,
  code: string,
): string {
  return hmac(pepper, `otp|${emailHashHex}|${code}`).toString("hex");
}

export function sameHex(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

export type Role = "citizen" | "operator";

export interface Session {
  tenantId: string;
  principalId: string;
  /** Citizens see their own data; operators see the tenant's cases. Never both. */
  role: Role;
  /** Expiry, ms since epoch. */
  exp: number;
}

export function issueSession(key: string, s: Session): string {
  const payload = Buffer.from(JSON.stringify(s), "utf8").toString("base64url");
  const mac = hmac(key, `v1.${payload}`).toString("base64url");
  return `v1.${payload}.${mac}`;
}

/** The session if the token is genuine, unexpired and for this tenant; otherwise null. */
export function readSession(
  key: string,
  token: string | undefined,
  tenantId: string,
  nowMs: number,
): Session | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;
  const [, payload, mac] = parts as [string, string, string];
  const expected = hmac(key, `v1.${payload}`);
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return null;
  let s: Session;
  try {
    s = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as Session;
  } catch {
    return null;
  }
  if (
    typeof s.exp !== "number" ||
    s.exp <= nowMs ||
    s.tenantId !== tenantId ||
    typeof s.principalId !== "string" ||
    (s.role !== "citizen" && s.role !== "operator")
  ) {
    return null;
  }
  return s;
}
