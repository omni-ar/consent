import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { newsreader, plexMono, plexSans } from "./fonts";
import "@consent/design/tokens.css";
import "@consent/design/base.css";
import "./globals.css";

const SITE = process.env.SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: {
    default:
      "Consent: DPDP consent and data-rights tooling for healthtech on AWS",
    template: "%s · Consent",
  },
  description:
    "Consent runs in your own AWS account, never touches your databases, and proves every DPDP consent and deadline with signed, verifiable evidence.",
  applicationName: "Consent",
  openGraph: { type: "website", siteName: "Consent", locale: "en_IN" },
  twitter: { card: "summary_large_image" },
  // Google Search Console verification, when Arjit adds the token (§21 item 18).
  ...(process.env.NEXT_PUBLIC_GSC_VERIFICATION
    ? { verification: { google: process.env.NEXT_PUBLIC_GSC_VERIFICATION } }
    : {}),
};

// Every page renders per request: the CSP nonce (proxy.ts) must be fresh each time.
export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  themeColor: "#f6f4ee",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plexSans.variable} ${plexMono.variable} ${newsreader.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
