import type { ConsentEvent } from "./consent";

/**
 * The ledger's hash-chain rule, shared by every side that writes or checks it
 * (journey.md §12). The canonical form is part of the contract: the data
 * plane, the SDK and the citizen's browser must agree byte for byte.
 *
 *   hash_n = SHA-256( bytes(hash_{n-1}) || utf8(canonicalJson(body_n)) )
 *   sig_n  = Ed25519( bytes(hash_n) ), base64url
 *
 * Uses Web Crypto only, so it runs unchanged in Node 22+ and in browsers.
 * Day 5's ledger core builds the writer (signer, conditional writes) on this.
 */

/** Everything in a ConsentEvent except the hash and signature it gets. */
export type ConsentEventBody = Omit<ConsentEvent, "hash" | "sig">;

/** An event that is hashed and chained but not yet signed by the data plane. */
export type ChainedEvent = Omit<ConsentEvent, "sig" | "keyId"> & {
  sig?: string;
  keyId?: string | undefined;
};

export const GENESIS_HASH = "0".repeat(64);

/** JSON with object keys sorted at every level, no whitespace. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .sort()
      .filter((k) => obj[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export function bodyOf(e: ChainedEvent): ConsentEventBody {
  return {
    tenantId: e.tenantId,
    principalId: e.principalId,
    eventId: e.eventId,
    seq: e.seq,
    purposeId: e.purposeId,
    action: e.action,
    noticeVersion: e.noticeVersion,
    occurredAt: e.occurredAt,
    prevHash: e.prevHash,
  };
}

export async function hashEvent(body: ConsentEventBody): Promise<string> {
  const prev = hexToBytes(body.prevHash);
  const text = new TextEncoder().encode(canonicalJson(body));
  const buf = new Uint8Array(prev.length + text.length);
  buf.set(prev, 0);
  buf.set(text, prev.length);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return bytesToHex(new Uint8Array(digest));
}

export type SignatureCheck = "valid" | "invalid" | "unsigned";

export interface LinkCheck {
  seq: number;
  /** The stored hash matches the entry's contents. */
  hashOk: boolean;
  /** prevHash matches the hash of the entry before it (or genesis). */
  linkOk: boolean;
  signature: SignatureCheck;
}

export interface ChainCheck {
  ok: boolean;
  links: LinkCheck[];
  /** Index of the first entry that fails, or null if every link holds. */
  brokenAt: number | null;
}

/**
 * Re-computes every hash and link, and checks each signature that exists
 * against the published Ed25519 public key (SPKI DER, base64url).
 * Unsigned entries don't break the chain; a wrong signature does.
 */
/**
 * Public keys to verify with: one SPKI key (base64url) for every entry, or a
 * map from `keyId` to key when keys have rotated. An entry naming a key the
 * map doesn't have fails as "invalid": it can't be shown to be ours.
 */
export type PublicKeys = string | Readonly<Record<string, string>>;

type VerifyKey = Awaited<ReturnType<typeof crypto.subtle.importKey>>;

export async function verifyChain(
  events: readonly ChainedEvent[],
  publicKeys: PublicKeys,
): Promise<ChainCheck> {
  const imported = new Map<string, Promise<VerifyKey>>();
  const keyFor = (keyId: string | undefined): Promise<VerifyKey> | null => {
    const spki =
      typeof publicKeys === "string"
        ? publicKeys
        : keyId
          ? publicKeys[keyId]
          : undefined;
    if (!spki) return null;
    let k = imported.get(spki);
    if (!k) {
      k = crypto.subtle.importKey(
        "spki",
        toArrayBuffer(base64UrlToBytes(spki)),
        { name: "Ed25519" },
        false,
        ["verify"],
      );
      imported.set(spki, k);
    }
    return k;
  };
  const ordered = [...events].sort((a, b) => a.seq - b.seq);
  const links: LinkCheck[] = [];
  let expectedPrev = GENESIS_HASH;
  for (const e of ordered) {
    const hashOk = (await hashEvent(bodyOf(e))) === e.hash;
    const linkOk = e.prevHash === expectedPrev;
    let signature: SignatureCheck = "unsigned";
    if (e.sig) {
      const key = keyFor(e.keyId);
      signature =
        key &&
        (await crypto.subtle.verify(
          { name: "Ed25519" },
          await key,
          toArrayBuffer(base64UrlToBytes(e.sig)),
          toArrayBuffer(hexToBytes(e.hash)),
        ))
          ? "valid"
          : "invalid";
    }
    links.push({ seq: e.seq, hashOk, linkOk, signature });
    expectedPrev = e.hash;
  }
  const brokenAt = links.findIndex(
    (l) => !l.hashOk || !l.linkOk || l.signature === "invalid",
  );
  return {
    ok: brokenAt === -1,
    links,
    brokenAt: brokenAt === -1 ? null : brokenAt,
  };
}

export function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function base64UrlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}
