/**
 * Interface copy for the Privacy Centre, in both v1 languages. Notice content
 * comes from the Notice contract; this file holds only the page's own words.
 * Rules: DESIGN.md §9 (sentence case, verbs on buttons, no banned words).
 * Hindi still needs a fluent reviewer before it ships.
 */
export type Locale = "en" | "hi";

const IST = "Asia/Kolkata";

export const copy = {
  en: {
    skip: "Skip to your choices",
    centre: "Privacy Centre",
    /** `{org}` is replaced by the brand name, kept out of machine translation. */
    kicker: "Your data at {org}",
    statement: (n: number) =>
      `We use ${n} kinds of your data. Here’s exactly why.`,
    lede: "You decide on each one separately. Turning one off is the same single step as turning it on, and you can change your mind at any time.",
    noticeMeta: (version: string, date: string) =>
      `Notice ${version} · published ${date}`,
    ledgerTitle: "Purposes and your consent",
    colNo: "No.",
    colPurpose: "Purpose",
    colConsent: "Your consent",
    dataUsed: "Data used",
    keptFor: "Kept for",
    ifOff: "If you turn this off",
    exactWording: "Read the exact wording",
    given: "Given",
    notGiven: "Not given",
    since: (when: string) => `Since ${when}`,
    withdrawnOn: (when: string) => `Withdrawn ${when}`,
    noChoice: "No choice recorded",
    announce: (purpose: string, given: boolean) =>
      `${purpose}: consent ${given ? "given" : "withdrawn"}.`,
    contact: "This Privacy Centre is run by {org}.",
    complaints: "Questions or complaints:",
    disclaimer: "Prototype with sample data. Not legal advice.",
  },
  hi: {
    skip: "सीधे अपनी पसंद पर जाएँ",
    centre: "प्राइवेसी सेंटर",
    kicker: "{org} में आपका डेटा",
    statement: (n: number) =>
      `हम आपके ${n} तरह के डेटा का इस्तेमाल करते हैं। यहाँ ठीक-ठीक बताया गया है कि क्यों।`,
    lede: "हर एक के बारे में आप अलग से तय करते हैं। किसी को बंद करना भी उतना ही एक कदम है जितना चालू करना, और आप कभी भी अपना फ़ैसला बदल सकते हैं।",
    noticeMeta: (version: string, date: string) =>
      `सूचना ${version} · ${date} को प्रकाशित`,
    ledgerTitle: "उद्देश्य और आपकी सहमति",
    colNo: "क्रम",
    colPurpose: "उद्देश्य",
    colConsent: "आपकी सहमति",
    dataUsed: "इस्तेमाल होने वाला डेटा",
    keptFor: "कितने समय तक",
    ifOff: "बंद करने पर",
    exactWording: "पूरी कानूनी भाषा पढ़ें",
    given: "दी गई",
    notGiven: "नहीं दी गई",
    since: (when: string) => `${when} से`,
    withdrawnOn: (when: string) => `${when} को वापस ली गई`,
    noChoice: "कोई फ़ैसला दर्ज नहीं",
    announce: (purpose: string, given: boolean) =>
      `${purpose}: सहमति ${given ? "दी गई" : "वापस ली गई"}।`,
    contact: "यह प्राइवेसी सेंटर {org} चलाता है।",
    complaints: "सवाल या शिकायत:",
    disclaimer: "नमूना डेटा वाला प्रोटोटाइप। यह कानूनी सलाह नहीं है।",
  },
} as const;

/** "3 Nov 2026" in India time. */
export function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: IST,
  }).format(new Date(iso));
}

/** "10:42 am IST" in India time. */
export function formatTime(iso: string, locale: Locale): string {
  const s = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: IST,
  }).format(new Date(iso));
  return `${s} IST`;
}

/** Date and time as separate lines, so neither wraps mid-value. */
export function formatWhen(
  iso: string,
  locale: Locale,
): { date: string; time: string } {
  return { date: formatDate(iso, locale), time: formatTime(iso, locale) };
}
