import {
  IBM_Plex_Mono,
  IBM_Plex_Sans,
  IBM_Plex_Sans_Devanagari,
  Newsreader,
} from "next/font/google";

/**
 * Fonts per DESIGN.md §5 and D17. Only Latin Plex Sans is preloaded. Serif
 * and mono faces are declared but only fetched where a page uses them (a
 * @font-face downloads on first use). The Devanagari faces are imported by
 * the Hindi root layout only, so English pages never carry them.
 */
export const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});

export const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
  preload: false,
  // No generic fallback inside the variable: the --mono stack (globals.css)
  // adds them after Plex Sans Devanagari on Hindi pages.
  fallback: [],
});

export const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-serif",
  display: "swap",
  preload: false,
  fallback: [],
});

/**
 * Hindi UI, body and headline statements (D44: no Devanagari serif; a third
 * ~55 KB face would push Hindi pages far past budget). Two weights carry the
 * Hindi hierarchy (400 text, 600 headings and state words). On Hindi
 * pages the Devanagari face comes FIRST in each stack: they cover only
 * Devanagari, so Latin falls through to Plex Sans / Newsreader, while Hindi
 * never reaches a Latin face's generic fallback (which would win otherwise).
 */
export const plexSansDevanagari = IBM_Plex_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "600"],
  variable: "--font-sans-deva",
  display: "swap",
  preload: false,
  // No fallbacks here: this face covers Devanagari only (unicode-range), and
  // a generic fallback in its list would catch Latin before Plex Sans.
  fallback: [],
  adjustFontFallback: false,
});
