import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";

/**
 * Fonts per DESIGN.md §5 and D17. Only Latin Plex Sans is preloaded. The serif
 * and mono faces are declared here but are only fetched by pages that use
 * them (a @font-face downloads on first use). Devanagari faces load on /hi
 * routes only, in their own layout.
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
  fallback: ["ui-monospace", "Consolas", "monospace"],
});

export const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-serif",
  display: "swap",
  preload: false,
  fallback: ["Georgia", "serif"],
});
