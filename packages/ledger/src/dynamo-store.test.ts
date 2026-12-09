import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DynamoLedgerStore } from "./dynamo-store";
import { Ledger } from "./ledger";
import { Ed25519Signer } from "./signer";
import { ConflictError } from "./store";

/**
 * Integration tests against DynamoDB Local (docker compose, `pnpm dev:infra`).
 * They never touch AWS: the client is pinned to the local endpoint with
 * placeholder credentials that DynamoDB Local ignores. If DynamoDB Local
 * isn't running, the suite is skipped (and says so).
 */
const endpoint = process.env.DYNAMODB_ENDPOINT ?? "http://localhost:8100";
const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(endpoint);

async function reachable(): Promise<boolean> {
  if (!isLocal) return false;
  try {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(1500) });
    return res.status > 0;
  } catch {
    return false;
  }
}

const up = await reachable();
if (!up)
  console.warn(
    `DynamoDB Local not reachable at ${endpoint}: skipping integration tests`,
  );

describe.skipIf(!up)("DynamoLedgerStore against DynamoDB Local", () => {
  const client = new DynamoDBClient({
    endpoint,
    region: "ap-south-1",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });
  const table = `consent-ledger-test-${Date.now()}`;
  const T = "nimbus-care";
  const P = "p_7KQ2M9";
  const grant = (principalId = P) => ({
    tenantId: T,
    principalId,
    purposeId: "analytics",
    action: "grant" as const,
    noticeVersion: "v001",
  });

  beforeAll(async () => {
    await DynamoLedgerStore.createTable(client, table);
  }, 40_000);

  afterAll(async () => {
    await DynamoLedgerStore.deleteTable(client, table).catch(() => {});
  });

  it("appends and reads back a verifiable chain", async () => {
    const store = new DynamoLedgerStore(client, table);
    const ledger = new Ledger(store, await Ed25519Signer.generate());
    await ledger.append(grant("p_A"));
    await ledger.append(grant("p_A"));
    expect((await store.history(T, "p_A")).map((e) => e.seq)).toEqual([0, 1]);
    expect((await ledger.verify(T, "p_A")).ok).toBe(true);
  });

  it("refuses a write against a stale head (the conditional transaction)", async () => {
    const store = new DynamoLedgerStore(client, table);
    const ledger = new Ledger(store, await Ed25519Signer.generate());
    const first = await ledger.append(grant("p_B"));
    const second = await ledger.append(grant("p_B"));
    // Replaying the second append against the old head must fail.
    await expect(
      store.append({ ...second, seq: 1 }, { seq: first.seq, hash: first.hash }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("never forks under 15 concurrent writers", async () => {
    const store = new DynamoLedgerStore(client, table);
    const ledger = new Ledger(store, await Ed25519Signer.generate());
    await Promise.all(
      Array.from({ length: 15 }, () => ledger.append(grant("p_C"))),
    );
    const chain = await store.history(T, "p_C");
    expect(chain.map((e) => e.seq)).toEqual(
      Array.from({ length: 15 }, (_, i) => i),
    );
    expect((await ledger.verify(T, "p_C")).ok).toBe(true);
  }, 60_000);

  it("detects tampering done directly in the table", async () => {
    const store = new DynamoLedgerStore(client, table);
    const ledger = new Ledger(store, await Ed25519Signer.generate());
    for (let i = 0; i < 3; i++) await ledger.append(grant("p_D"));
    const victim = (await store.history(T, "p_D"))[1]!;
    await store.unsafeTamper({ ...victim, action: "withdraw" });
    const r = await ledger.verify(T, "p_D");
    expect(r.ok).toBe(false);
    expect(r.brokenAt).toBe(1);
  });

  it("checkpoints every principal's head", async () => {
    const store = new DynamoLedgerStore(client, table);
    const heads = await store.heads(T);
    expect(heads.map((h) => h.principalId).sort()).toEqual([
      "p_A",
      "p_B",
      "p_C",
      "p_D",
    ]);
  });
});
