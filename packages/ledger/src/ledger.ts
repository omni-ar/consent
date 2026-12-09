import {
  Checkpoint,
  ConsentEvent,
  GENESIS_HASH,
  bytesToBase64Url,
  canonicalJson,
  hashEvent,
  hexToBytes,
  verifyChain,
  type ChainCheck,
  type ConsentAction,
  type ConsentEventBody,
} from "@consent/contracts";
import { headsRoot } from "./merkle";
import type { Signer } from "./signer";
import { ConflictError, type LedgerStore } from "./store";
import { ulid } from "./ulid";

export interface AppendInput {
  tenantId: string;
  principalId: string;
  purposeId: string;
  action: ConsentAction;
  noticeVersion: string;
}

export interface LedgerOptions {
  /** Injected clock (tests). */
  now?: () => Date;
  /** How many times to re-read the head after a conflict before giving up. */
  maxAttempts?: number;
  /** Waits between attempts (tests can make it instant). */
  sleep?: (ms: number) => Promise<void>;
  /** Older keys by keyId (SPKI, base64url), so entries signed before a rotation still verify. */
  previousKeys?: Readonly<Record<string, string>>;
}

/**
 * The consent ledger core (journey.md §14, Day 5). Appends hash-chained,
 * signed entries per principal with optimistic concurrency: read the head,
 * build and sign the next entry, write it only if the head hasn't moved,
 * otherwise back off (jittered) and try again. Concurrent writers serialise; the chain
 * never forks (the store guarantees the atomic check).
 */
export class Ledger {
  private readonly now: () => Date;
  private readonly maxAttempts: number;

  constructor(
    private readonly store: LedgerStore,
    private readonly signer: Signer,
    private readonly options: LedgerOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
    this.maxAttempts = options.maxAttempts ?? 10;
    this.sleep =
      options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  private readonly sleep: (ms: number) => Promise<void>;

  /**
   * "Full jitter" exponential backoff: a random wait up to 5 ms · 2^attempt,
   * capped at 250 ms. Contending writers spread out instead of colliding again.
   */
  private backoff(attempt: number): Promise<void> {
    const cap = Math.min(250, 5 * 2 ** attempt);
    return this.sleep(Math.random() * cap);
  }

  async append(input: AppendInput): Promise<ConsentEvent> {
    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      const head = await this.store.head(input.tenantId, input.principalId);
      const at = this.now();
      const body: ConsentEventBody = {
        tenantId: input.tenantId,
        principalId: input.principalId,
        eventId: ulid(at.getTime()),
        seq: head ? head.seq + 1 : 0,
        purposeId: input.purposeId,
        action: input.action,
        noticeVersion: input.noticeVersion,
        occurredAt: at.toISOString(),
        prevHash: head ? head.hash : GENESIS_HASH,
      };
      const hash = await hashEvent(body);
      const sig = bytesToBase64Url(await this.signer.sign(hexToBytes(hash)));
      // Validate before writing: nothing malformed ever reaches the store.
      const event = ConsentEvent.parse({
        ...body,
        hash,
        sig,
        keyId: this.signer.keyId,
      });
      try {
        await this.store.append(event, head);
        return event;
      } catch (e) {
        if (e instanceof ConflictError && attempt < this.maxAttempts) {
          await this.backoff(attempt);
          continue;
        }
        throw e;
      }
    }
    throw new ConflictError(`gave up after ${this.maxAttempts} attempts`);
  }

  history(tenantId: string, principalId: string): Promise<ConsentEvent[]> {
    return this.store.history(tenantId, principalId);
  }

  /** Every key this ledger can verify with: the current one and any previous ones. */
  async publicKeys(): Promise<Record<string, string>> {
    return {
      ...this.options.previousKeys,
      [this.signer.keyId]: bytesToBase64Url(await this.signer.publicKey()),
    };
  }

  async verify(tenantId: string, principalId: string): Promise<ChainCheck> {
    return verifyChain(
      await this.history(tenantId, principalId),
      await this.publicKeys(),
    );
  }

  /** A signed Merkle checkpoint over every principal's head (D46). */
  async checkpoint(tenantId: string, number: number): Promise<Checkpoint> {
    const heads = await this.store.heads(tenantId);
    const unsigned = {
      tenantId,
      number,
      createdAt: this.now().toISOString(),
      heads: heads.length,
      root: await headsRoot(heads),
      keyId: this.signer.keyId,
    };
    const sig = await this.signer.sign(
      new TextEncoder().encode(canonicalJson(unsigned)),
    );
    return Checkpoint.parse({ ...unsigned, sig: bytesToBase64Url(sig) });
  }
}
