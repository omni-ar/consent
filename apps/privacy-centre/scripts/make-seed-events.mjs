// Generates lib/fixtures/seed-events.json: a short, genuine consent history for
// the sample patient. Hashes are real SHA-256 links and signatures are real
// Ed25519, made with a throwaway key whose private half is never written out.
// Only the public key is saved, so the prototype can verify the chain.
//
// Run from apps/privacy-centre:  node scripts/make-seed-events.mjs
//
// Chain rule (journey.md §12, formalised on Day 5 in the ledger core):
//   hash_n = SHA-256( bytes(hash_{n-1}) || utf8(canonical_json(event_n without hash, sig)) )
//   sig_n  = Ed25519(hash_n bytes), base64url

import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  sign,
} from "node:crypto";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function ulid(ms) {
  let time = "";
  for (let i = 0, t = ms; i < 10; i++, t = Math.floor(t / 32)) {
    time = CROCKFORD[t % 32] + time;
  }
  const rand = [...randomBytes(16)].map((b) => CROCKFORD[b % 32]).join("");
  return time + rand;
}

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

const { publicKey, privateKey } = generateKeyPairSync("ed25519");

const history = [
  ["consultations", "grant", "2026-11-03T05:12:40.000Z"],
  ["reminders", "grant", "2026-11-03T05:12:58.000Z"],
  ["analytics", "grant", "2026-11-03T05:13:05.000Z"],
];

const events = [];
let prevHash = "0".repeat(64);

history.forEach(([purposeId, action, occurredAt], seq) => {
  const body = {
    tenantId: "nimbus-care",
    principalId: "p_7KQ2M9",
    eventId: ulid(Date.parse(occurredAt)),
    seq,
    purposeId,
    action,
    noticeVersion: "v001",
    occurredAt,
    prevHash,
  };
  const hash = createHash("sha256")
    .update(Buffer.from(prevHash, "hex"))
    .update(canonicalJson(body), "utf8")
    .digest("hex");
  const sig = sign(null, Buffer.from(hash, "hex"), privateKey).toString(
    "base64url",
  );
  events.push({ ...body, hash, sig });
  prevHash = hash;
});

const out = {
  algorithm: "Ed25519",
  publicKey: publicKey
    .export({ format: "der", type: "spki" })
    .toString("base64url"),
  events,
};

const target = fileURLToPath(
  new URL("../lib/fixtures/seed-events.json", import.meta.url),
);
writeFileSync(target, `${JSON.stringify(out, null, 2)}\n`);
console.log(`Wrote ${events.length} events to ${target}`);
