"use client";

import type { RightsRequest } from "@consent/contracts";
import { useEffect, useState } from "react";
import { copy, type Locale } from "../lib/i18n";
import { live, readSession } from "../lib/live";
import { localePath } from "../lib/site";
import { RequestBody } from "./pages/RequestPage";

/**
 * A request tracker, live: fetched from the data plane in the browser and
 * re-read every 15 seconds while the request is open, so stamps land as the
 * workflow moves. Someone else's request is simply "not found".
 */
export function LiveRequest({
  locale,
  requestId,
}: {
  locale: Locale;
  requestId: string;
}) {
  const t = copy[locale];
  const [request, setRequest] = useState<RightsRequest | null>(null);
  const [state, setState] = useState<
    "loading" | "ready" | "missing" | "signed-out"
  >("loading");

  useEffect(() => {
    const s = readSession();
    if (!s) {
      setState("signed-out");
      return;
    }
    let timer = 0;
    let cancelled = false;
    const load = async () => {
      try {
        const { request: r } = await live.myRequest(s, requestId);
        if (cancelled) return;
        setRequest(r);
        setState("ready");
        if (!r.stages.some((x) => x.stage === "closed"))
          timer = window.setTimeout(load, 15_000);
      } catch {
        if (!cancelled) setState("missing");
      }
    };
    void load();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [requestId]);

  if (state === "signed-out") {
    return (
      <p style={{ paddingBlock: "var(--s-12)" }}>
        {t.signInPrompt}{" "}
        <a href={localePath(locale, "/sign-in")}>{t.signInToChoose}</a>
      </p>
    );
  }
  if (state === "missing") {
    return (
      <div style={{ paddingBlock: "var(--s-12)" }}>
        <h1>{t.notFoundTitle}</h1>
        <p>{t.notFoundBody}</p>
      </div>
    );
  }
  if (!request) {
    return (
      <p role="status" style={{ paddingBlock: "var(--s-12)" }}>
        {t.loadingChoices}
      </p>
    );
  }
  return <RequestBody locale={locale} request={request} now={new Date()} />;
}
