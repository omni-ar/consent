import { RightsRequest } from "@consent/contracts";
import { notice } from "./notice";

/**
 * Sample rights requests for the fictional patient, shaped exactly like
 * `RightsRequest`. Times are relative to `now`, in legal days, so the clock
 * always shows a live state, and LEGAL_DAY_SECONDS=60 compresses the whole
 * story into minutes. Periods come from the customer's published notice.
 *
 * The story is the demo's (journey.md §15): an erasure that closed with a
 * partial result (account and analytics erased, consultation notes kept under
 * medical-record retention), and an open complaint.
 */
export function sampleRequests(
  now: Date,
  legalDaySeconds: number,
): RightsRequest[] {
  const L = legalDaySeconds * 1000;
  const ago = (days: number) =>
    new Date(now.getTime() - days * L).toISOString();
  const base = {
    tenantId: notice.tenantId,
    principalId: "p_7KQ2M9",
    legalDaySeconds,
  };

  // The erasure arrived 12.4 legal days ago and closed on day 10.
  const e0 = 12.4;
  // Retention runs on the calendar, not the legal clock: 3 years from the
  // last consultation, here about 2 months before today.
  const eraseBy = new Date(now.getTime() + (3 * 365 - 60) * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const erasure = RightsRequest.parse({
    ...base,
    requestId: "RQ-2611-0042",
    type: "erasure",
    receivedAt: ago(e0),
    periodDays: notice.responsePeriods.erasure,
    stages: [
      { stage: "received", at: ago(e0) },
      { stage: "verified", at: ago(e0 - 0.02) },
      { stage: "sent", at: ago(e0 - 1.05) },
      { stage: "evidence", at: ago(e0 - 8.6) },
      { stage: "closed", at: ago(e0 - 9.3) },
    ],
    outcome: {
      erased: [
        {
          label: { en: "Your account and profile", hi: "आपका खाता और प्रोफ़ाइल" },
          handlerId: "accounts",
          erasedAt: ago(e0 - 2.2),
        },
        {
          label: { en: "App usage records", hi: "ऐप इस्तेमाल के रिकॉर्ड" },
          handlerId: "analytics",
          erasedAt: ago(e0 - 1.4),
        },
        {
          label: {
            en: "Reminder schedule and the phone number used for it",
            hi: "रिमाइंडर का शेड्यूल और उसके लिए इस्तेमाल हुआ फ़ोन नंबर",
          },
          handlerId: "messaging",
          erasedAt: ago(e0 - 8.6),
        },
      ],
      retained: [
        {
          label: {
            en: "Consultation notes and prescriptions",
            hi: "परामर्श के नोट्स और दवा की पर्चियाँ",
          },
          handlerId: "ehr",
          // VERIFY: medical-record retention period (journey.md §4, §17 Q3).
          basis: {
            en: "Medical records must be kept for 3 years after your last consultation, under medical record rules.",
            hi: "चिकित्सा रिकॉर्ड के नियमों के तहत, मेडिकल रिकॉर्ड आपके आख़िरी परामर्श के बाद 3 साल तक रखने होते हैं।",
          },
          eraseBy,
        },
      ],
    },
  });

  // The complaint arrived 3.6 legal days ago and is with the systems now.
  const g0 = 3.6;
  const grievance = RightsRequest.parse({
    ...base,
    requestId: "RQ-2612-0007",
    type: "grievance",
    receivedAt: ago(g0),
    periodDays: notice.responsePeriods.grievance,
    stages: [
      { stage: "received", at: ago(g0) },
      { stage: "verified", at: ago(g0 - 0.03) },
      { stage: "sent", at: ago(g0 - 1.2) },
    ],
  });

  return [grievance, erasure];
}

export function findRequest(
  requests: readonly RightsRequest[],
  requestId: string,
): RightsRequest | undefined {
  return requests.find((r) => r.requestId === requestId);
}
