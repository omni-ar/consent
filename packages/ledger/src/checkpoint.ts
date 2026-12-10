import {
  base64UrlToBytes,
  canonicalJson,
  type ChainHead,
  type Checkpoint,
  type PublicKeys,
} from "@consent/contracts";
import { headsRoot } from "./merkle";

export interface CheckpointCheck {
  signatureOk: boolean;
  /** Only when `heads` were given: does the root match them? */
  rootOk: boolean | null;
}

/**
 * Checks a checkpoint's signature against the published key(s) and, given
 * the heads it claims to cover, recomputes the Merkle root. A third party can
 * run this with nothing but the checkpoint and our public key.
 */
export async function verifyCheckpoint(
  cp: Checkpoint,
  publicKeys: PublicKeys,
  heads?: readonly ChainHead[],
): Promise<CheckpointCheck> {
  const spki =
    typeof publicKeys === "string" ? publicKeys : publicKeys[cp.keyId];
  let signatureOk = false;
  if (spki) {
    const { sig, ...unsigned } = cp;
    const key = await crypto.subtle.importKey(
      "spki",
      // .slice() gives a plain-ArrayBuffer view, which Web Crypto's types require.
      base64UrlToBytes(spki).slice(),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    signatureOk = await crypto.subtle.verify(
      { name: "Ed25519" },
      key,
      base64UrlToBytes(sig).slice(),
      new TextEncoder().encode(canonicalJson(unsigned)),
    );
  }
  const rootOk = heads
    ? heads.length === cp.heads && (await headsRoot(heads)) === cp.root
    : null;
  return { signatureOk, rootOk };
}
