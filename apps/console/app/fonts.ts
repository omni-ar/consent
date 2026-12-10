import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";

/** Fonts per DESIGN.md §5 and D17: only Latin Plex Sans is preloaded. */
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
