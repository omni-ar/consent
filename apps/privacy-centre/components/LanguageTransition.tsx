"use client";

import { useEffect } from "react";

/** "/hi/requests/x" and "/requests/x" are the same page in two languages. */
function samePageOtherLanguage(from: string, to: string): boolean {
  const strip = (p: string) => p.replace(/^\/hi(?=\/|$)/, "") || "/";
  const isHi = (p: string) => /^\/hi(\/|$)/.test(p);
  return strip(from) === strip(to) && isHi(from) !== isHi(to);
}

interface PageSwapEvent extends Event {
  activation: { entry: { url: string } | null } | null;
  viewTransition: { skipTransition(): void } | null;
}

/**
 * Keeps the cross-document view transition for language switches only
 * (DESIGN.md §7.10: motion explains something). Every other navigation is
 * skipped, so moving between pages never animates for decoration.
 */
export function LanguageTransition() {
  useEffect(() => {
    function onSwap(e: Event) {
      const ev = e as PageSwapEvent;
      if (!ev.viewTransition) return;
      const to = ev.activation?.entry?.url;
      if (
        !to ||
        !samePageOtherLanguage(location.pathname, new URL(to).pathname)
      ) {
        ev.viewTransition.skipTransition();
      }
    }
    window.addEventListener("pageswap", onSwap);
    return () => window.removeEventListener("pageswap", onSwap);
  }, []);
  return null;
}
