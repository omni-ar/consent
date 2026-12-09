import { z } from "zod";
import { Sha256Hex } from "./consent";

/**
 * A signed checkpoint of a tenant's whole ledger (journey.md §12, D46): the
 * RFC 6962 Merkle root over every principal's chain head, signed with the
 * ledger key and written to S3 Object Lock. Each principal's chain proves its
 * own order; the checkpoint fixes all of them at a moment, so a chain can't be
 * silently rewound or dropped after the fact.
 */
export const ChainHead = z.object({
  principalId: z.string().min(1),
  seq: z.number().int().nonnegative(),
  hash: Sha256Hex,
});
export type ChainHead = z.infer<typeof ChainHead>;

export const Checkpoint = z.object({
  tenantId: z.string().min(1),
  /** Monotonic per tenant. */
  number: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
  /** How many principal chains the root covers. */
  heads: z.number().int().nonnegative(),
  root: Sha256Hex,
  keyId: z.string().min(1),
  /** base64url Ed25519 signature over the canonical JSON of everything above. */
  sig: z.string().min(1),
});
export type Checkpoint = z.infer<typeof Checkpoint>;
