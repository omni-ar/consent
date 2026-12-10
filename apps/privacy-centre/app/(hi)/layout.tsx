import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { newsreader, plexMono, plexSans, plexSansDevanagari } from "../fonts";
import { LanguageTransition } from "../../components/LanguageTransition";
import "@consent/design/tokens.css";
import "@consent/design/base.css";
import "../globals.css";

export const metadata: Metadata = {
  // Absolute base for canonical and hreflang links (launch checklist §21).
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3001"),
  title: {
    default: "प्राइवेसी सेंटर",
    template: "%s · प्राइवेसी सेंटर",
  },
  description:
    "देखें कि कौन-सा डेटा किस काम के लिए इस्तेमाल होता है, हर उद्देश्य के लिए सहमति दें या वापस लें, और अपने अनुरोधों की स्थिति देखें।",
};

// Every page renders per request: the CSP nonce (proxy.ts) must be fresh each time.
export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  themeColor: "#f6f4ee",
  colorScheme: "light",
};

/**
 * Root layout for Hindi routes (/hi/...): lang="hi" on <html>, and the only
 * place the Devanagari face loads (D17).
 */
export default function HindiLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="hi"
      className={`${plexSans.variable} ${plexMono.variable} ${newsreader.variable} ${plexSansDevanagari.variable}`}
    >
      <body>
        {children}
        <LanguageTransition />
      </body>
    </html>
  );
}
