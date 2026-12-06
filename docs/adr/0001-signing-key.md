# ADR 0001: Ed25519 signing key in SSM Parameter Store (dev), KMS in production

- **Status:** accepted (dev). Revisit before any real customer deployment.
- **Date:** 2026-12-06

## Context

Every consent event is hash-chained and signed, and periodic checkpoints are signed and written to S3 Object Lock. Signatures turn the ledger into evidence: anyone with the public key can check that the data plane wrote an entry, and that it hasn't changed since.

The ideal home for a signing key is a hardware-backed service where the private key **never leaves the hardware** (AWS KMS asymmetric keys). The data plane asks KMS to sign, and KMS returns only the signature.

This project must stay at $0 on AWS. A KMS customer-managed key costs about USD 1 per month, plus per-request charges beyond the free allowance.

## Decision

1. Signing goes through one interface in the code:

   ```ts
   interface Signer {
     readonly keyId: string;
     readonly algorithm: "Ed25519" | "ECDSA_SHA_256";
     sign(message: Uint8Array): Promise<Uint8Array>;
     publicKey(): Promise<Uint8Array>;
   }
   ```

2. **Dev implementation (`SsmEd25519Signer`):** an Ed25519 private key is generated at deploy time and stored as an SSM Parameter Store **SecureString** (encrypted with the AWS-managed `aws/ssm` key, which is free). The signing Lambda reads it once per cold start and signs in memory with Node's `crypto` module.
3. **Production implementation (`KmsSigner`):** a KMS asymmetric key (`ECC_NIST_P256` / `ECDSA_SHA_256`, or Ed25519 if KMS supports it at build time: **VERIFY**). The Lambda calls `kms:Sign` and never sees the private key. Switching is a one-file change plus a config flag. The ledger records `keyId` and `algorithm` on every entry, so both kinds of signature verify side by side.

## Consequences

**Accepted risks (dev only):**

- The **raw private key enters Lambda memory.** Anyone who can run code in that Lambda, or read the parameter (`ssm:GetParameter` with decryption), can sign forged entries. KMS removes this class of attack.
- Key rotation is manual: write a new parameter version and publish the new public key. Old entries keep verifying against their recorded `keyId`.

**Mitigations in place:**

- IAM: only the signing Lambda's role may `ssm:GetParameter` on that one parameter path. No human role reads it in normal operation.
- The hash chain is still tamper-evident without the key: changing any entry breaks every later hash. Signatures add **who wrote it**. Checkpoints in Object Lock add **when it was fixed**.
- The public key is published with every checkpoint, so third parties can verify without trusting us.

**What a reviewer should take away:** the trade-off is deliberate, contained behind `Signer`, and listed in the README's "Known trade-offs". The production path is KMS.
