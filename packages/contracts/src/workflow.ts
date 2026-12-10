import { z } from "zod";
import { Sha256Hex } from "./consent";
import { ErasedItem, RequestType, RetainedItem } from "./rights";

/**
 * The erasure workflow's messages (journey.md §6.4, §13). We never execute a
 * DELETE in the customer's systems: we send each registered handler a signed
 * webhook, it does the work in its own database, then posts back evidence
 * (what it erased, what it must keep and why). The closing receipt itemises
 * both and is signed with the ledger key.
 */

/** A customer handler that owns some data categories (journey.md §12, HANDLER#h). */
export const HandlerConfig = z.object({
  handlerId: z.string().regex(/^[a-z][a-z0-9-]{1,39}$/),
  /** HTTPS in production; http://localhost or host.docker.internal only for local runs. */
  url: z.url(),
  /** Which data categories this handler holds, for routing requests. */
  categories: z.array(z.string().min(1)).min(1),
});
export type HandlerConfig = z.infer<typeof HandlerConfig>;

/** What we POST to a handler (signed with its secret, Consent-Signature header). */
export const WebhookEvent = z.object({
  type: z.literal("rights.request.created"),
  /** Unique per delivery attempt: the handler's idempotency key. */
  deliveryId: z.string().min(1),
  requestId: z.string().min(1),
  requestType: RequestType,
  tenantId: z.string().min(1),
  principalId: z.string().min(1),
  handlerId: z.string().min(1),
  deadlineAt: z.iso.datetime(),
  /** Where to POST evidence (signed with the same secret). */
  callbackUrl: z.url(),
  /** True on the reminder delivery after the first wait ran out. */
  reminder: z.boolean(),
});
export type WebhookEvent = z.infer<typeof WebhookEvent>;

/** What a handler POSTs back once it has done the work. */
export const EvidenceSubmission = z.object({
  requestId: z.string().min(1),
  handlerId: z.string().min(1),
  erased: z.array(ErasedItem),
  retained: z.array(RetainedItem),
});
export type EvidenceSubmission = z.infer<typeof EvidenceSubmission>;

/** One handler's result inside the closing receipt. */
export const HandlerResult = z.object({
  handlerId: z.string().min(1),
  status: z.enum(["evidence", "no-evidence"]),
});
export type HandlerResult = z.infer<typeof HandlerResult>;

/** The signed receipt that closes an erasure (DESIGN.md §7.6). */
export const ErasureReceipt = z.object({
  tenantId: z.string().min(1),
  principalId: z.string().min(1),
  requestId: z.string().min(1),
  receivedAt: z.iso.datetime(),
  closedAt: z.iso.datetime(),
  deadlineAt: z.iso.datetime(),
  handlers: z.array(HandlerResult),
  erased: z.array(ErasedItem),
  retained: z.array(RetainedItem),
  /** SHA-256 of the canonical JSON of everything above. */
  digest: Sha256Hex,
  keyId: z.string().min(1),
  /** base64url Ed25519 signature over the digest bytes. */
  sig: z.string().min(1),
});
export type ErasureReceipt = z.infer<typeof ErasureReceipt>;

/**
 * A dry-run ping to a handler from the hourly self-test: proves the handler
 * is reachable and verifies our signature, without doing any work.
 */
export const PingEvent = z.object({
  type: z.literal("consent.ping"),
  deliveryId: z.string().min(1),
  tenantId: z.string().min(1),
  handlerId: z.string().min(1),
});
export type PingEvent = z.infer<typeof PingEvent>;
