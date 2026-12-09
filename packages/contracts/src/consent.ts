import { z } from "zod";
import { NoticeVersion, PurposeId } from "./notice";

/** A grant or a withdrawal. DPDP s.6: withdrawing must be as easy as giving. */
export const ConsentAction = z.enum(["grant", "withdraw"]);
export type ConsentAction = z.infer<typeof ConsentAction>;

/** Lowercase hex SHA-256 digest. */
export const Sha256Hex = z.string().regex(/^[0-9a-f]{64}$/);

/**
 * One entry in the per-tenant consent ledger (journey.md §12).
 * hash_n = SHA-256(hash_{n-1} || canonical_json(event_n)), signed with Ed25519.
 */
export const ConsentEvent = z.object({
  tenantId: z.string().min(1),
  principalId: z.string().min(1), // pseudonymous, never an email
  eventId: z.string().min(1), // ULID
  seq: z.number().int().nonnegative(),
  purposeId: PurposeId,
  action: ConsentAction,
  noticeVersion: NoticeVersion,
  occurredAt: z.iso.datetime(),
  prevHash: Sha256Hex,
  hash: Sha256Hex,
  sig: z.string().min(1), // base64url Ed25519 signature over `hash`
  /**
   * Which signing key made `sig` (ADR 0001: keys rotate; old entries keep
   * verifying against the key they name). Not part of the hashed body: a
   * wrong keyId can only make verification fail, never pass.
   */
  keyId: z.string().min(1).optional(),
});
export type ConsentEvent = z.infer<typeof ConsentEvent>;
