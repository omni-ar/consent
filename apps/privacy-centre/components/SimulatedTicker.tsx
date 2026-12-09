"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * In compressed demo time (LEGAL_DAY_SECONDS ≠ 86400) a legal day passes in
 * seconds, so the server-rendered clock re-renders once per legal day. In
 * real time it renders nothing and never polls.
 */
export function SimulatedTicker({ seconds }: { seconds: number | null }) {
  const router = useRouter();
  useEffect(() => {
    if (!seconds) return;
    const id = window.setInterval(() => router.refresh(), seconds * 1000);
    return () => window.clearInterval(id);
  }, [router, seconds]);
  return null;
}
