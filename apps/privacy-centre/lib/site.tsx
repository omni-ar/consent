import type { ReactNode } from "react";
import type { Locale } from "./i18n";

/** Seconds per legal day, from LEGAL_DAY_SECONDS (default: a real day). */
export function legalDaySeconds(): number {
  const raw = process.env.LEGAL_DAY_SECONDS;
  const n = raw ? Number(raw) : 86_400;
  return Number.isInteger(n) && n > 0 ? n : 86_400;
}

/** The same page in a locale: "/" ↔ "/hi", "/requests/x" ↔ "/hi/requests/x". */
export function localePath(locale: Locale, path: string): string {
  const clean = path === "/" ? "" : path;
  return locale === "hi" ? `/hi${clean}` : clean || "/";
}

/** Puts the brand into a copy template, marked so browsers don't translate it. */
export function withBrand(template: string, brand: string): ReactNode {
  const [before = "", after = ""] = template.split("{org}");
  return (
    <>
      {before}
      <span translate="no">{brand}</span>
      {after}
    </>
  );
}
