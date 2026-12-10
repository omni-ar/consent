import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { newsreader, plexMono, plexSans } from "../fonts";
import { LanguageTransition } from "../../components/LanguageTransition";
import "@consent/design/tokens.css";
import "@consent/design/base.css";
import "../globals.css";

export const metadata: Metadata = {
  // Absolute base for canonical and hreflang links (launch checklist §21).
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3001"),
  title: {
    default: "Privacy Centre",
    template: "%s · Privacy Centre",
  },
  description:
    "See what data is used and why, give or withdraw consent for each purpose, and track your requests.",
};

// Every page renders per request: the CSP nonce (proxy.ts) must be fresh each time.
export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  themeColor: "#f6f4ee",
  colorScheme: "light",
};

/** Root layout for English routes. Hindi routes have their own (app/(hi)). */
export default function EnglishLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plexSans.variable} ${plexMono.variable} ${newsreader.variable}`}
    >
      <body>
        {children}
        <LanguageTransition />
      </body>
    </html>
  );
}
