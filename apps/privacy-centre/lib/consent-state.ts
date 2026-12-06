import type { ConsentAction, ConsentEvent } from "@consent/contracts";

export interface PurposeConsent {
  given: boolean;
  /** The latest action recorded, or null if the person has never chosen. */
  lastAction: ConsentAction | null;
  /** ISO time of the latest action, or null. */
  at: string | null;
}

/**
 * Current consent per purpose, from the ledger. The latest event (by `seq`)
 * for a purpose wins. A purpose with no events is "not given": consent is
 * never assumed (no pre-ticked boxes, DESIGN.md §3).
 */
export function currentConsent(
  purposeIds: readonly string[],
  events: readonly ConsentEvent[],
): Record<string, PurposeConsent> {
  const out: Record<string, PurposeConsent> = {};
  for (const id of purposeIds) {
    out[id] = { given: false, lastAction: null, at: null };
  }
  const ordered = [...events].sort((a, b) => a.seq - b.seq);
  for (const e of ordered) {
    if (!(e.purposeId in out)) continue;
    out[e.purposeId] = {
      given: e.action === "grant",
      lastAction: e.action,
      at: e.occurredAt,
    };
  }
  return out;
}
