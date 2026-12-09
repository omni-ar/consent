# ADR 0002: One hash chain per principal, a signed Merkle checkpoint per tenant

- **Status:** accepted
- **Date:** 2026-12-10
- **Code:** `packages/ledger`, `packages/contracts/src/chain.ts`, `packages/contracts/src/checkpoint.ts`

## Context

The plan (journey.md §12) chained every consent event of a tenant into one sequence, with one ledger head. Two problems:

1. **Privacy.** The Privacy Centre lets a citizen verify their own receipts in the browser. With one tenant-wide chain, verifying entry _n_ needs entry _n−1_, which belongs to someone else. Every check would leak other people's consent history.
2. **Contention.** One head for the whole tenant means every consent change anywhere competes for the same conditional write.

## Decision

1. **Each principal (citizen) has their own hash chain**: `hash_n = SHA-256(hash_{n-1} ‖ canonical_json(body_n))`, Ed25519-signed, starting from the all-zero genesis hash. A citizen's chain contains only their own entries, so they can verify all of it.
2. **The chain never forks.** In DynamoDB, an entry's sort key is its sequence number (`E#000000000042`), and each append is one `TransactWriteItems`:
   - put the entry with `attribute_not_exists(pk)`, which refuses a second entry at the same position;
   - move the principal's head with a condition on the head that was read (`seq` and `hash`), or create it if none exists.

   Either both writes happen or neither. Writers that lose retry with jittered exponential backoff (`Ledger.append`).

3. **Tenant-wide integrity comes from checkpoints.** Periodically, the data plane takes every principal's head, builds an **RFC 6962 Merkle root** over them (sorted by principal), signs `{tenantId, number, createdAt, heads, root, keyId}`, and writes it to S3 Object Lock (Week 2). A checkpoint fixes all chains at a moment: no chain can later be rewound, dropped or replaced without the root changing.
4. **Every entry and checkpoint records its `keyId`** (ADR 0001), so keys can rotate and old entries still verify against the key they name.

## Consequences

- A citizen can verify their full history with only their own entries and our public key. Nobody else's data is involved.
- Writers for different citizens never contend.
- What a single chain can't show by itself (for example, "this chain was deleted entirely") is covered by the checkpoint: a principal's head is a leaf of the signed root.
- **Accepted:** between checkpoints, a privileged attacker could rewrite a whole chain consistently and re-sign it **only if they also had the signing key** (ADR 0001's accepted dev risk; KMS removes it in production). The checkpoint interval bounds the window.
- **Not built yet:** Merkle inclusion proofs (to show one citizen their leaf is in a checkpoint without revealing the others). The RFC 6962 tree shape makes them straightforward to add.
