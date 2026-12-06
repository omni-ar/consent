import { describe, expect, it } from "vitest";
import seed from "./fixtures/seed-events.json";
import {
  fingerprintBits,
  fingerprintPath,
  groupedHash,
  shortHash,
} from "./fingerprint";

const a = seed.events[0]!.hash;
const b = seed.events[1]!.hash;

function flipBit(hex: string, bit: number): string {
  const nibble = Math.floor(bit / 4);
  const v = parseInt(hex[nibble]!, 16) ^ (8 >> (bit % 4));
  return hex.slice(0, nibble) + v.toString(16) + hex.slice(nibble + 1);
}

describe("hash fingerprint", () => {
  it("draws one stroke per bit: 256 cells", () => {
    expect(fingerprintBits(a)).toHaveLength(256);
    expect(fingerprintPath(a).match(/M/g)).toHaveLength(256);
  });

  it("flips exactly one stroke when one bit of the hash flips", () => {
    for (const bit of [0, 7, 100, 255]) {
      const before = fingerprintBits(a);
      const after = fingerprintBits(flipBit(a, bit));
      const changed = before.flatMap((v, i) => (v !== after[i] ? [i] : []));
      expect(changed).toEqual([bit]);
    }
  });

  it("redraws about half the strokes for a different entry", () => {
    const x = fingerprintBits(a);
    const y = fingerprintBits(b);
    const diff = x.filter((v, i) => v !== y[i]).length;
    expect(diff).toBeGreaterThan(96);
    expect(diff).toBeLessThan(160);
  });

  it("refuses anything that isn't a SHA-256 hex digest", () => {
    expect(() => fingerprintBits("abc")).toThrow();
  });

  it("formats short and grouped forms", () => {
    expect(shortHash(a)).toBe(`${a.slice(0, 4)}…${a.slice(-4)}`);
    expect(groupedHash(a).split(" ")).toHaveLength(16);
  });
});
