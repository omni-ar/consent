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

    // Receipt slip (DESIGN.md §7.2)
    deskTitle: "Your latest receipt",
    citizensCopy: "Citizen’s copy",
    receiptTitle: "Consent receipt",
    serial: (n: string) => `No. ${n}`,
    rPurpose: "Purpose",
    rAction: "Action",
    rTime: "Time",
    rNotice: "Notice",
    rEntry: "Ledger entry",
    actionGrant: "Consent given",
    actionWithdraw: "Consent withdrawn",
    rHash: "Hash",
    showHash: "Show the full hash",
    copyHash: "Copy hash",
    copied: "Copied",
    signed: "Signed by the ledger",
    unsigned: "Signature pending in this prototype",
    keep: "Keep this receipt. It records what you chose and when, and anyone can check it against the ledger.",
    saveReceipt: "Save receipt",
    printReceipt: "Print receipt",
    fingerprintLabel: (short: string) => `Fingerprint of receipt ${short}`,
    printed: (serial: string) => `Receipt ${serial} printed.`,
    seeReceipt: "See receipt",

    // Chain check (DESIGN.md §7.3)
    chainTitle: "Check the ledger",
    chainLede:
      "Each change is a numbered entry, linked to the one before it by its hash. If anyone edits an entry, its hash stops matching and the chain breaks there. Your browser checks this itself, with the ledger’s public key.",
    verify: "Verify the chain",
    verifying: "Checking…",
    tamper: "Edit entry 2 to test it",
    untamper: "Undo the edit",
    tamperedNote:
      "Entry 2 is changed in this page only, as a test: its action now says the opposite.",
    notChecked: "Not checked yet",
    resultOk: (n: number, unsigned: number) =>
      unsigned === 0
        ? `All ${n} links hold, and every entry is signed.`
        : `All ${n} links hold. ${n - unsigned} signed, ${unsigned} waiting for a signature.`,
    resultBroken: (entry: number) =>
      `Broken at entry ${entry}: its contents no longer match its hash.`,
    linkHolds: "Holds",
    linkBroken: "Broken",
    linkAfter: "Can’t be trusted",
    colEntry: "Entry",
    colChange: "Change",
    colCheck: "Check",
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

    deskTitle: "आपकी ताज़ा रसीद",
    citizensCopy: "नागरिक प्रति",
    receiptTitle: "सहमति की रसीद",
    serial: (n: string) => `क्रमांक ${n}`,
    rPurpose: "उद्देश्य",
    rAction: "कार्रवाई",
    rTime: "समय",
    rNotice: "सूचना",
    rEntry: "लेजर प्रविष्टि",
    actionGrant: "सहमति दी गई",
    actionWithdraw: "सहमति वापस ली गई",
    rHash: "हैश",
    showHash: "पूरा हैश दिखाएँ",
    copyHash: "हैश कॉपी करें",
    copied: "कॉपी हो गया",
    signed: "लेजर द्वारा हस्ताक्षरित",
    unsigned: "इस प्रोटोटाइप में हस्ताक्षर बाकी है",
    keep: "यह रसीद संभालकर रखें। इसमें दर्ज है कि आपने क्या चुना और कब, और कोई भी इसे लेजर से मिलाकर जाँच सकता है।",
    saveReceipt: "रसीद सेव करें",
    printReceipt: "रसीद प्रिंट करें",
    fingerprintLabel: (short: string) => `रसीद ${short} का फ़िंगरप्रिंट`,
    printed: (serial: string) => `रसीद ${serial} प्रिंट हो गई।`,
    seeReceipt: "रसीद देखें",

    chainTitle: "लेजर की जाँच करें",
    chainLede:
      "हर बदलाव एक क्रमांकित प्रविष्टि है, जो अपने हैश से पिछली प्रविष्टि से जुड़ी है। अगर कोई किसी प्रविष्टि को बदले, तो उसका हैश मेल नहीं खाता और कड़ी वहीं टूट जाती है। आपका ब्राउज़र लेजर की सार्वजनिक कुंजी से यह ख़ुद जाँचता है।",
    verify: "कड़ियों की जाँच करें",
    verifying: "जाँच हो रही है…",
    tamper: "जाँचने के लिए प्रविष्टि 2 बदलें",
    untamper: "बदलाव वापस लें",
    tamperedNote:
      "प्रविष्टि 2 सिर्फ़ इस पेज में, जाँच के लिए बदली गई है: अब उसकी कार्रवाई उल्टी लिखी है।",
    notChecked: "अभी जाँच नहीं हुई",
    resultOk: (n: number, unsigned: number) =>
      unsigned === 0
        ? `सभी ${n} कड़ियाँ सही हैं, और हर प्रविष्टि पर हस्ताक्षर है।`
        : `सभी ${n} कड़ियाँ सही हैं। ${n - unsigned} पर हस्ताक्षर है, ${unsigned} पर हस्ताक्षर बाकी है।`,
    resultBroken: (entry: number) =>
      `प्रविष्टि ${entry} पर कड़ी टूटी है: उसकी सामग्री अब उसके हैश से मेल नहीं खाती।`,
    linkHolds: "सही",
    linkBroken: "टूटी",
    linkAfter: "भरोसे लायक नहीं",
    colEntry: "प्रविष्टि",
    colChange: "बदलाव",
    colCheck: "जाँच",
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
