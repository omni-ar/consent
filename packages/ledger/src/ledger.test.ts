import { generateKeyPairSync } from "node:crypto";
import { bodyOf, bytesToBase64Url, hashEvent } from "@consent/contracts";
import { describe, expect, it } from "vitest";
import { verifyCheckpoint } from "./checkpoint";
import { Ledger } from "./ledger";
import { merkleRoot } from "./merkle";
import { Ed25519Signer } from "./signer";
import { ConflictError, InMemoryLedgerStore, type LedgerStore } from "./store";

const T = "nimbus-care";
const P = "p_7KQ2M9";
const grant = (purposeId: string) => ({
  tenantId: T,
  principalId: P,
  purposeId,
  action: "grant" as const,
  noticeVersion: "v001",
});

async function setup(n = 0) {
  const store = new InMemoryLedgerStore();
  const signer = await Ed25519Signer.generate();
  const ledger = new Ledger(store, signer);
  for (let i = 0; i < n; i++)
    await ledger.append(grant(i % 2 ? "analytics" : "reminders"));
  return { store, signer, ledger };
}

describe("append", () => {
  it("builds a signed chain from genesis, recording the key", async () => {
    const { ledger, signer } = await setup(3);
    const chain = await ledger.history(T, P);
    expect(chain.map((e) => e.seq)).toEqual([0, 1, 2]);
    expect(chain[0]?.prevHash).toBe("0".repeat(64));
    expect(chain[1]?.prevHash).toBe(chain[0]?.hash);
    expect(chain.every((e) => e.keyId === signer.keyId)).toBe(true);
    expect((await ledger.verify(T, P)).ok).toBe(true);
  });

  it("keeps each principal's chain separate", async () => {
    const { ledger } = await setup(2);
    await ledger.append({ ...grant("analytics"), principalId: "p_OTHER" });
    expect((await ledger.history(T, "p_OTHER")).map((e) => e.seq)).toEqual([0]);
    expect((await ledger.history(T, P)).map((e) => e.seq)).toEqual([0, 1]);
  });

  it("never forks under concurrent writers: 25 appends at once give seq 0..24", async () => {
    const { ledger } = await setup();
    const results = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        ledger.append(grant(i % 2 ? "analytics" : "reminders")),
      ),
    );
    expect(new Set(results.map((e) => e.seq)).size).toBe(25);
    const chain = await ledger.history(T, P);
    expect(chain.map((e) => e.seq)).toEqual(
      Array.from({ length: 25 }, (_, i) => i),
    );
    expect((await ledger.verify(T, P)).ok).toBe(true);
  }, 20_000);

  it("gives up with ConflictError if the head keeps moving", async () => {
    const signer = await Ed25519Signer.generate();
    const alwaysMoving: LedgerStore = {
      head: async () => null,
      append: async () => {
        throw new ConflictError();
      },
      history: async () => [],
      heads: async () => [],
    };
    const ledger = new Ledger(alwaysMoving, signer, {
      maxAttempts: 3,
      sleep: async () => {},
    });
    await expect(ledger.append(grant("analytics"))).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it("refuses malformed input before anything is written", async () => {
    const { ledger, store } = await setup();
    await expect(
      ledger.append({ ...grant("analytics"), noticeVersion: "1" }),
    ).rejects.toThrow();
    expect(await store.history(T, P)).toEqual([]);
  });
});

describe("tamper-detect", () => {
  it("breaks at the entry whose stored contents were edited", async () => {
    const { ledger, store } = await setup(4);
    store.unsafeTamper(T, P, 2, (e) => ({ ...e, action: "withdraw" }));
    const r = await ledger.verify(T, P);
    expect(r.ok).toBe(false);
    expect(r.brokenAt).toBe(2);
    expect(r.links[2]?.hashOk).toBe(false);
  });

  it("breaks when an attacker also re-computes the hash (the signature no longer matches)", async () => {
    const { ledger, store } = await setup(4);
    const forged = (await store.history(T, P))[1]!;
    forged.action = "withdraw";
    forged.hash = await hashEvent(bodyOf(forged));
    store.unsafeTamper(T, P, 1, () => forged);
    const r = await ledger.verify(T, P);
    expect(r.brokenAt).toBe(1);
    expect(r.links[1]?.signature).toBe("invalid");
  });

  it("breaks when an entry is re-pointed at the wrong predecessor", async () => {
    const { ledger, store } = await setup(3);
    store.unsafeTamper(T, P, 2, (e) => ({ ...e, prevHash: "f".repeat(64) }));
    expect((await ledger.verify(T, P)).brokenAt).toBe(2);
  });
});

describe("keys", () => {
  it("loads a PKCS#8 key (as stored in SSM) and signs verifiably", async () => {
    const { privateKey } = generateKeyPairSync("ed25519");
    const pkcs8 = new Uint8Array(
      privateKey.export({ format: "der", type: "pkcs8" }),
    );
    const a = await Ed25519Signer.fromPkcs8(pkcs8);
    const b = await Ed25519Signer.fromPkcs8(pkcs8);
    expect(a.keyId).toBe(b.keyId);
    expect(a.keyId).toMatch(/^ed25519:[0-9a-f]{16}$/);
    const ledger = new Ledger(new InMemoryLedgerStore(), a);
    await ledger.append(grant("analytics"));
    expect((await ledger.verify(T, P)).ok).toBe(true);
  });

  it("verifies a chain across a key rotation", async () => {
    const store = new InMemoryLedgerStore();
    const oldKey = await Ed25519Signer.generate();
    const newKey = await Ed25519Signer.generate();
    await new Ledger(store, oldKey).append(grant("analytics"));
    await new Ledger(store, oldKey).append(grant("reminders"));
    const rotated = new Ledger(store, newKey, {
      previousKeys: {
        [oldKey.keyId]: bytesToBase64Url(await oldKey.publicKey()),
      },
    });
    await rotated.append(grant("marketing"));
    const r = await rotated.verify(T, P);
    expect(r.ok).toBe(true);
    // Without the old key, the old entries can't be shown to be ours.
    const forgetful = new Ledger(store, newKey);
    expect((await forgetful.verify(T, P)).brokenAt).toBe(0);
  });
});

describe("checkpoints", () => {
  it("signs a Merkle root over every principal's head", async () => {
    const { ledger, store } = await setup(3);
    await ledger.append({ ...grant("analytics"), principalId: "p_A" });
    const cp = await ledger.checkpoint(T, 1);
    const keys = await ledger.publicKeys();
    const heads = await store.heads(T);
    expect(cp.heads).toBe(2);
    expect(await verifyCheckpoint(cp, keys, heads)).toEqual({
      signatureOk: true,
      rootOk: true,
    });
  });

  it("detects a rewound chain and an edited checkpoint", async () => {
    const { ledger, store } = await setup(3);
    const cp = await ledger.checkpoint(T, 1);
    const keys = await ledger.publicKeys();
    const heads = await store.heads(T);
    const rewound = heads.map((h) => ({ ...h, seq: h.seq - 1 }));
    expect((await verifyCheckpoint(cp, keys, rewound)).rootOk).toBe(false);
    expect(
      (await verifyCheckpoint({ ...cp, heads: 99 }, keys)).signatureOk,
    ).toBe(false);
  });
});

describe("RFC 6962 Merkle tree hash", () => {
  const enc = (s: string) => new TextEncoder().encode(s);
  it("matches the RFC's definitions for empty and single-leaf trees", async () => {
    // MTH({}) = SHA-256() ; MTH({""}) = SHA-256(0x00)
    expect(await merkleRoot([])).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(await merkleRoot([enc("")])).toBe(
      "6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d",
    );
  });

  it("splits at the largest power of two and never duplicates the last leaf", async () => {
    const three = await merkleRoot([enc("a"), enc("b"), enc("c")]);
    const four = await merkleRoot([enc("a"), enc("b"), enc("c"), enc("c")]);
    expect(three).not.toBe(four);
  });
});
