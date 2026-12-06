import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { newsreader, plexMono, plexSans } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Privacy Centre",
    template: "%s · Privacy Centre",
  },
  description:
    "See what data is used and why, give or withdraw consent for each purpose, and track your requests.",
};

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
