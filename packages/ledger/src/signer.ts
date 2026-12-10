import type { webcrypto } from "node:crypto";
import { bytesToHex } from "@consent/contracts";

type Key = webcrypto.CryptoKey;

/**
 * Every ledger signature goes through this interface (ADR 0001). Dev signs
 * with an Ed25519 key held in SSM Parameter Store; production swaps in a KMS
 * signer whose private key never leaves the HSM. Both record `keyId`, so
 * signatures from either verify side by side.
 */
export interface Signer {
  readonly keyId: string;
  readonly algorithm: "Ed25519" | "ECDSA_SHA_256";
  sign(message: Uint8Array): Promise<Uint8Array>;
  /** The public key as SPKI DER, published with every checkpoint. */
  publicKey(): Promise<Uint8Array>;
}

/** A stable, public key id: "ed25519:" + the first 16 hex of SHA-256(SPKI). */
export async function keyIdOf(spki: Uint8Array): Promise<string> {
  // .slice(): Web Crypto's types want a view over a plain ArrayBuffer.
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", spki.slice()),
  );
  return `ed25519:${bytesToHex(digest).slice(0, 16)}`;
}

/**
 * Ed25519 with Web Crypto. `generate()` is for tests and local runs;
 * `fromPkcs8()` is how the data plane loads the key it reads from SSM
 * (SecureString) once per cold start. ADR 0001's accepted risk applies: the
 * private key is in memory; KMS removes that.
 */
export class Ed25519Signer implements Signer {
  readonly algorithm = "Ed25519" as const;

  private constructor(
    readonly keyId: string,
    private readonly privateKey: Key,
    private readonly spki: Uint8Array,
  ) {}

  static async generate(): Promise<Ed25519Signer> {
    const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
      "sign",
      "verify",
    ])) as webcrypto.CryptoKeyPair;
    const spki = new Uint8Array(
      await crypto.subtle.exportKey("spki", pair.publicKey),
    );
    return new Ed25519Signer(await keyIdOf(spki), pair.privateKey, spki);
  }

  /** Loads a PKCS#8 private key and derives its public half. */
  static async fromPkcs8(pkcs8: Uint8Array): Promise<Ed25519Signer> {
    const extractable = await crypto.subtle.importKey(
      "pkcs8",
      pkcs8.slice(),
      { name: "Ed25519" },
      true,
      ["sign"],
    );
    const jwk = await crypto.subtle.exportKey("jwk", extractable);
    if (!jwk.x) throw new Error("PKCS#8 key has no public component");
    const pub = await crypto.subtle.importKey(
      "jwk",
      { kty: "OKP", crv: "Ed25519", x: jwk.x },
      { name: "Ed25519" },
      true,
      ["verify"],
    );
    const spki = new Uint8Array(await crypto.subtle.exportKey("spki", pub));
    // Keep a non-extractable copy for signing, so the key can't be read back out.
    const privateKey = await crypto.subtle.importKey(
      "pkcs8",
      pkcs8.slice(),
      { name: "Ed25519" },
      false,
      ["sign"],
    );
    return new Ed25519Signer(await keyIdOf(spki), privateKey, spki);
  }

  async sign(message: Uint8Array): Promise<Uint8Array> {
    return new Uint8Array(
      await crypto.subtle.sign(
        { name: "Ed25519" },
        this.privateKey,
        message.slice(),
      ),
    );
  }

  async publicKey(): Promise<Uint8Array> {
    return this.spki.slice();
  }
}
