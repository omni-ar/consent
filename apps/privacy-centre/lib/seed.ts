/** FNV-1a: a small, stable 32-bit hash, so seeded details never change between renders. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A stable number in [min, max) derived from `text`. */
export function seeded(text: string, min: number, max: number): number {
  return min + (hash32(text) / 0x1_0000_0000) * (max - min);
}
