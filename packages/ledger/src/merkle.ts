import { bytesToHex, canonicalJson, type ChainHead } from "@consent/contracts";

/**
 * Merkle tree hash per RFC 6962 (Certificate Transparency), §2.1:
 *   leaf  = SHA-256(0x00 || data)
 *   node  = SHA-256(0x01 || left || right)
 *   split = the largest power of two smaller than n
 * Domain-separated leaves and nodes, and no duplicated last leaf, avoid the
 * second-preimage and duplicate-leaf ambiguities of naive trees.
 */
async function sha256(...parts: Uint8Array[]): Promise<Uint8Array> {
  const len = parts.reduce((n, p) => n + p.length, 0);
  const buf = new Uint8Array(len);
  let o = 0;
  for (const p of parts) {
    buf.set(p, o);
    o += p.length;
  }
  return new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
}

const LEAF = Uint8Array.of(0);
const NODE = Uint8Array.of(1);

/** RFC 6962 Merkle Tree Hash of raw leaf data (exported for the test vectors). */
export async function merkleRoot(
  leaves: readonly Uint8Array[],
): Promise<string> {
  return bytesToHex(await mth(leaves));
}

async function mth(leaves: readonly Uint8Array[]): Promise<Uint8Array> {
  if (leaves.length === 0) return sha256();
  if (leaves.length === 1) return sha256(LEAF, leaves[0]!);
  let k = 1;
  while (k * 2 < leaves.length) k *= 2;
  return sha256(
    NODE,
    await mth(leaves.slice(0, k)),
    await mth(leaves.slice(k)),
  );
}

/** Leaves are the chain heads in principalId order, so the root is deterministic. */
export function orderHeads(heads: readonly ChainHead[]): ChainHead[] {
  return [...heads].sort((a, b) =>
    a.principalId < b.principalId ? -1 : a.principalId > b.principalId ? 1 : 0,
  );
}

export async function headsRoot(heads: readonly ChainHead[]): Promise<string> {
  const enc = new TextEncoder();
  const leaves = orderHeads(heads).map((h) =>
    enc.encode(
      canonicalJson({ principalId: h.principalId, seq: h.seq, hash: h.hash }),
    ),
  );
  return merkleRoot(leaves);
}
