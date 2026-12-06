import { ConsentEvent, verifyChain } from "@consent/contracts";
import { describe, expect, it } from "vitest";
import seed from "./fixtures/seed-events.json";

// The fixture is written by scripts/make-seed-events.mjs (Node crypto). This
// proves the shared Web Crypto verifier agrees with it byte for byte.
describe("seed history", () => {
  it("is a valid, fully signed chain", async () => {
    const events = seed.events.map((e) => ConsentEvent.parse(e));
    const r = await verifyChain(events, seed.publicKey);
    expect(r.ok).toBe(true);
    expect(r.links.map((l) => l.signature)).toEqual([
      "valid",
      "valid",
      "valid",
    ]);
  });
});
