import type { ChainHead, ConsentEvent } from "@consent/contracts";

export interface StoredHead {
  seq: number;
  hash: string;
}

/** The head moved (or the sequence number was taken) since it was read. */
export class ConflictError extends Error {
  constructor(message = "ledger head moved; re-read and retry") {
    super(message);
    this.name = "ConflictError";
  }
}

/**
 * Persistence for per-principal hash chains (D46). The one invariant that
 * matters: **a chain never forks**. `append` writes the event at its sequence
 * number and moves the head from `expected` to it in one atomic step, and
 * fails with ConflictError if either the slot is taken or the head moved.
 * DynamoDB does this with a conditional TransactWriteItems; the in-memory
 * store mirrors the same semantics for tests.
 */
export interface LedgerStore {
  head(tenantId: string, principalId: string): Promise<StoredHead | null>;
  append(event: ConsentEvent, expected: StoredHead | null): Promise<void>;
  /** The principal's whole chain, by sequence number. */
  history(tenantId: string, principalId: string): Promise<ConsentEvent[]>;
  /** Every principal's head, for a checkpoint. */
  heads(tenantId: string): Promise<ChainHead[]>;
}

/** Same contract as the DynamoDB store, in memory. Every call yields, so tests see real interleaving. */
export class InMemoryLedgerStore implements LedgerStore {
  private readonly events = new Map<string, ConsentEvent[]>();
  private readonly headsByTenant = new Map<string, Map<string, StoredHead>>();

  private key(tenantId: string, principalId: string) {
    return `${tenantId}\u0000${principalId}`;
  }

  async head(
    tenantId: string,
    principalId: string,
  ): Promise<StoredHead | null> {
    await Promise.resolve();
    const h = this.headsByTenant.get(tenantId)?.get(principalId);
    return h ? { ...h } : null;
  }

  async append(
    event: ConsentEvent,
    expected: StoredHead | null,
  ): Promise<void> {
    await Promise.resolve();
    const tenantHeads =
      this.headsByTenant.get(event.tenantId) ?? new Map<string, StoredHead>();
    const current = tenantHeads.get(event.principalId) ?? null;
    const chain =
      this.events.get(this.key(event.tenantId, event.principalId)) ?? [];
    const slotTaken = chain.some((e) => e.seq === event.seq);
    const headMoved =
      (current === null) !== (expected === null) ||
      (current !== null &&
        expected !== null &&
        (current.seq !== expected.seq || current.hash !== expected.hash));
    if (slotTaken || headMoved) throw new ConflictError();
    chain.push(structuredClone(event));
    this.events.set(this.key(event.tenantId, event.principalId), chain);
    tenantHeads.set(event.principalId, { seq: event.seq, hash: event.hash });
    this.headsByTenant.set(event.tenantId, tenantHeads);
  }

  async history(
    tenantId: string,
    principalId: string,
  ): Promise<ConsentEvent[]> {
    await Promise.resolve();
    return structuredClone(
      this.events.get(this.key(tenantId, principalId)) ?? [],
    ).sort((a, b) => a.seq - b.seq);
  }

  async heads(tenantId: string): Promise<ChainHead[]> {
    await Promise.resolve();
    return [...(this.headsByTenant.get(tenantId) ?? new Map()).entries()].map(
      ([principalId, h]) => ({ principalId, seq: h.seq, hash: h.hash }),
    );
  }

  /** Test-only: change a stored entry the way an attacker with database access could. */
  unsafeTamper(
    tenantId: string,
    principalId: string,
    seq: number,
    change: (e: ConsentEvent) => ConsentEvent,
  ): void {
    const chain = this.events.get(this.key(tenantId, principalId)) ?? [];
    const i = chain.findIndex((e) => e.seq === seq);
    if (i >= 0) chain[i] = change(chain[i]!);
  }
}
