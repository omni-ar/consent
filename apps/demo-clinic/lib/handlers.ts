import type { ErasedItem, RetainedItem } from "@consent/sdk";

/**
 * What each of Nimbus Care's systems does with an erasure request, and the
 * evidence it reports (journey.md §15, step 3). The clinic is fictional; its
 * "databases" are this process's memory.
 *
 * - accounts, analytics, messaging: erase, and say when.
 * - ehr: consultation notes must be kept under medical-record rules (VERIFY
 *   the period, journey.md §17 Q3), so it reports them as kept, with the
 *   legal basis and the date they will be erased.
 */
export const HANDLER_IDS = [
  "accounts",
  "analytics",
  "messaging",
  "ehr",
] as const;
export type HandlerId = (typeof HANDLER_IDS)[number];

export function isHandlerId(id: string): id is HandlerId {
  return (HANDLER_IDS as readonly string[]).includes(id);
}

export function evidenceFor(
  handlerId: HandlerId,
  now: Date,
): { erased: ErasedItem[]; retained: RetainedItem[] } {
  const at = now.toISOString();
  switch (handlerId) {
    case "accounts":
      return {
        erased: [
          {
            label: {
              en: "Your account and profile",
              hi: "आपका खाता और प्रोफ़ाइल",
            },
            handlerId,
            erasedAt: at,
          },
        ],
        retained: [],
      };
    case "analytics":
      return {
        erased: [
          {
            label: { en: "App usage records", hi: "ऐप इस्तेमाल के रिकॉर्ड" },
            handlerId,
            erasedAt: at,
          },
        ],
        retained: [],
      };
    case "messaging":
      return {
        erased: [
          {
            label: {
              en: "Reminder schedule and the phone number used for it",
              hi: "रिमाइंडर का शेड्यूल और उसके लिए इस्तेमाल हुआ फ़ोन नंबर",
            },
            handlerId,
            erasedAt: at,
          },
        ],
        retained: [],
      };
    case "ehr": {
      const eraseBy = new Date(now);
      eraseBy.setUTCFullYear(eraseBy.getUTCFullYear() + 3);
      return {
        erased: [],
        retained: [
          {
            label: {
              en: "Consultation notes and prescriptions",
              hi: "परामर्श के नोट्स और दवा की पर्चियाँ",
            },
            handlerId,
            basis: {
              en: "Medical records must be kept for 3 years after your last consultation, under medical record rules.",
              hi: "चिकित्सा रिकॉर्ड के नियमों के तहत, मेडिकल रिकॉर्ड आपके आख़िरी परामर्श के बाद 3 साल तक रखने होते हैं।",
            },
            eraseBy: eraseBy.toISOString().slice(0, 10),
          },
        ],
      };
    }
  }
}

/** Demo switches: make one handler slow (seconds) or failing, for escalation demos. */
export function behaviour(handlerId: HandlerId): {
  delayMs: number;
  fail: boolean;
} {
  const slow = process.env.SLOW_HANDLER === handlerId;
  return {
    delayMs: slow
      ? Number(process.env.SLOW_HANDLER_SECONDS ?? 120) * 1000
      : 300,
    fail: process.env.FAILING_HANDLER === handlerId,
  };
}
