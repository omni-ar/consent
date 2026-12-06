/**
 * The hash fingerprint (DESIGN.md §7.3). A SHA-256 hash has exactly 256 bits,
 * and the glyph has exactly 256 cells (16 × 16): each bit draws its cell's
 * diagonal, "/" for 1 and "\" for 0, row by row from the first byte's high bit.
 *
 * So the glyph *is* the hash, bit for bit, not a decoration seeded by it. Any
 * change to an entry gives a new hash, which redraws about half the strokes;
 * and one flipped bit of a stored hash flips exactly one stroke.
 */
export const GRID = 16;

/** 256 booleans, true for "/". */
export function fingerprintBits(hashHex: string): boolean[] {
  if (!/^[0-9a-f]{64}$/.test(hashHex)) {
    throw new Error("fingerprint needs a 64-char lowercase hex SHA-256");
  }
  const bits: boolean[] = [];
  for (let i = 0; i < 64; i += 2) {
    const byte = parseInt(hashHex.slice(i, i + 2), 16);
    for (let b = 7; b >= 0; b--) bits.push(((byte >> b) & 1) === 1);
  }
  return bits;
}

/** One SVG path drawing all 256 strokes, in a 16 × 16 unit box. */
export function fingerprintPath(hashHex: string): string {
  return fingerprintBits(hashHex)
    .map((up, i) => {
      const x = i % GRID;
      const y = Math.floor(i / GRID);
      return up ? `M${x} ${y + 1}l1 -1` : `M${x} ${y}l1 1`;
    })
    .join("");
}

/** `9f2c…a41e`: the short form shown in text (DESIGN.md §5). */
export function shortHash(hashHex: string): string {
  return `${hashHex.slice(0, 4)}…${hashHex.slice(-4)}`;
}

/** Full hash in blocks of 4, for display when expanded. */
export function groupedHash(hashHex: string): string {
  return hashHex.match(/.{1,4}/g)?.join(" ") ?? hashHex;
}
