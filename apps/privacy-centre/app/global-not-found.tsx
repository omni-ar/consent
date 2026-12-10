import type { Metadata } from "next";
import { NotFoundPage } from "../components/pages/NotFoundPage";
import { newsreader, plexMono, plexSans } from "./fonts";
import "@consent/design/tokens.css";
import "@consent/design/base.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Page not found · Privacy Centre",
  description: "This page doesn’t exist. Go back to the Privacy Centre.",
  robots: { index: false },
};

/** URLs that match no route at all (both root layouts are bypassed). */
export default function GlobalNotFound() {
  return (
    <html
      lang="en"
      className={`${plexSans.variable} ${plexMono.variable} ${newsreader.variable}`}
    >
      <body>
        <NotFoundPage locale="en" />
      </body>
    </html>
  );
}
