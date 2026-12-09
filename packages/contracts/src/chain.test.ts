import type { webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  GENESIS_HASH,
  bodyOf,
  bytesToBase64Url,
  canonicalJson,
  hashEvent,
  hexToBytes,
  verifyChain,
  type ChainedEvent,
} from "./chain";

async function makeChain(signed: boolean[]) {
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
    "sign",
    "verify",
  ])) as webcrypto.CryptoKeyPair;
  const spki = new Uint8Array(
    await crypto.subtle.exportKey("spki", pair.publicKey),
  );
  const events: ChainedEvent[] = [];
  let prevHash = GENESIS_HASH;
  for (let seq = 0; seq < signed.length; seq++) {
    const body = {
      tenantId: "t",
      principalId: "p_1",
      eventId: `e${seq}`,
      seq,
      purposeId: "analytics",
      action: seq % 2 === 0 ? ("grant" as const) : ("withdraw" as const),
      noticeVersion: "v001",
      occurredAt: `2026-12-0${seq + 1}T10:00:00.000Z`,
      prevHash,
    };
    const hash = await hashEvent(body);
    const e: ChainedEvent = { ...body, hash };
    if (signed[seq]) {
      const sig = await crypto.subtle.sign(
        { name: "Ed25519" },
        pair.privateKey,
        hexToBytes(hash),
      );
      e.sig = bytesToBase64Url(new Uint8Array(sig));
    }
    events.push(e);
    prevHash = hash;
  }
  return { events, publicKey: bytesToBase64Url(spki) };
}

describe("canonicalJson", () => {
  it("sorts keys at every level and drops undefined", () => {
    expect(
      canonicalJson({ b: 1, a: { d: [2, { f: 1, e: 0 }], c: undefined } }),
    ).toBe('{"a":{"d":[2,{"e":0,"f":1}]},"b":1}');
  });
});

describe("verifyChain", () => {
  it("accepts an intact, fully signed chain", async () => {
    const { events, publicKey } = await makeChain([true, true, true]);
    const r = await verifyChain(events, publicKey);
    expect(r.ok).toBe(true);
    expect(r.links.every((l) => l.signature === "valid")).toBe(true);
  });

  it("treats unsigned entries as unsigned, not broken", async () => {
    const { events, publicKey } = await makeChain([true, false]);
    const r = await verifyChain(events, publicKey);
    expect(r.ok).toBe(true);
    expect(r.links[1]?.signature).toBe("unsigned");
  });

  it("breaks at the entry whose contents were edited", async () => {
    const { events, publicKey } = await makeChain([true, true, true]);
    events[1] = { ...events[1]!, action: "grant" };
    const r = await verifyChain(events, publicKey);
    expect(r.ok).toBe(false);
    expect(r.brokenAt).toBe(1);
    expect(r.links[1]?.hashOk).toBe(false);
  });

  it("breaks when an entry is re-hashed but not re-signed", async () => {
    const { events, publicKey } = await makeChain([true, true]);
    const edited = { ...events[1]!, action: "grant" as const };
    edited.hash = await hashEvent(bodyOf(edited));
    const r = await verifyChain([events[0]!, edited], publicKey);
    expect(r.brokenAt).toBe(1);
    expect(r.links[1]?.signature).toBe("invalid");
  });

  it("breaks when an entry is removed from the middle", async () => {
    const { events, publicKey } = await makeChain([true, true, true]);
    const r = await verifyChain([events[0]!, events[2]!], publicKey);
    expect(r.brokenAt).toBe(1);
    expect(r.links[1]?.linkOk).toBe(false);
  });
});

describe("verifyChain with rotated keys", () => {
  async function keyPair() {
    const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
      "sign",
      "verify",
    ])) as webcrypto.CryptoKeyPair;
    const spki = new Uint8Array(
      await crypto.subtle.exportKey("spki", pair.publicKey),
    );
    return { pair, spki: bytesToBase64Url(spki) };
  }
  async function entry(
    seq: number,
    prevHash: string,
    key: webcrypto.CryptoKeyPair,
    keyId: string,
  ) {
    const body = {
      tenantId: "t",
      principalId: "p_1",
      eventId: `e${seq}`,
      seq,
      purposeId: "analytics",
      action: "grant" as const,
      noticeVersion: "v001",
      occurredAt: `2026-12-0${seq + 1}T10:00:00.000Z`,
      prevHash,
    };
    const hash = await hashEvent(body);
    const sig = await crypto.subtle.sign(
      { name: "Ed25519" },
      key.privateKey,
      hexToBytes(hash),
    );
    return { ...body, hash, sig: bytesToBase64Url(new Uint8Array(sig)), keyId };
  }

  it("verifies each entry against the key it names, across a rotation", async () => {
    const a = await keyPair();
    const b = await keyPair();
    const first = await entry(0, GENESIS_HASH, a.pair, "key-a");
    const second = await entry(1, first.hash, b.pair, "key-b");
    const keys = { "key-a": a.spki, "key-b": b.spki };
    const r = await verifyChain([first, second], keys);
    expect(r.ok).toBe(true);
    expect(r.links.map((l) => l.signature)).toEqual(["valid", "valid"]);
  });

  it("fails an entry that names a key it wasn't signed with, or an unknown key", async () => {
    const a = await keyPair();
    const b = await keyPair();
    const first = await entry(0, GENESIS_HASH, a.pair, "key-a");
    const keys = { "key-a": a.spki, "key-b": b.spki };
    expect(
      (await verifyChain([{ ...first, keyId: "key-b" }], keys)).brokenAt,
    ).toBe(0);
    expect(
      (await verifyChain([{ ...first, keyId: "key-z" }], keys)).links[0]
        ?.signature,
    ).toBe("invalid");
  });
});
