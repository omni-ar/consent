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

    // Language switch (DESIGN.md §7.10)
    languageLabel: "Language",

    // Requests list and tracker (DESIGN.md §7.4, §7.6)
    requestsTitle: "Your requests",
    requestsLede:
      "Requests you’ve made about your data, and how far each one has got.",
    colRequest: "Request",
    colType: "Type",
    colStatus: "Stage",
    colClock: "Legal clock",
    requestType: {
      access: "Access to your data",
      correction: "Correction",
      erasure: "Erasure",
      grievance: "Complaint",
    },
    requestTitle: {
      access: "Your request to see your data",
      correction: "Your correction request",
      erasure: "Your erasure request",
      grievance: "Your complaint",
    },
    stage: {
      received: "Received",
      verified: "Identity checked",
      sent: "Sent to systems",
      evidence: "Evidence back",
      closed: "Closed",
    },
    requestNo: (id: string) => `Request ${id}`,
    daysLeft: (left: number, period: number) =>
      `${left} of ${period} days left`,
    closedOnDay: (day: number, period: number) =>
      `Closed on day ${day} of ${period}`,
    daysLate: (n: number) => `${n} ${n === 1 ? "day" : "days"} late`,
    statementErased: (erased: number, kept: number) =>
      kept === 0
        ? `We erased all ${erased} kinds of your data.`
        : `We erased ${erased} kinds of your data. We have to keep ${kept} for now.`,
    statementOpen: (day: number, period: number, by: string) =>
      `We’re on day ${day} of ${period}. You’ll hear from us by ${by}.`,
    statementLate: (n: number, by: string) =>
      `This is ${n} ${n === 1 ? "day" : "days"} late. We should have answered by ${by}.`,
    statementClosed: (day: number, period: number) =>
      `Closed on day ${day} of ${period}.`,
    receivedLabel: "Received",
    dueLabel: "Answer due by",
    /** `{org}` is replaced by the brand name. */
    periodGrievance: (n: number) =>
      `{org} answers complaints within ${n} days. That is the period it publishes; the DPDP Rules, 2025 cap it at 90 days (Rule 14(3)).`,
    periodOther: (n: number) =>
      `{org} commits to finishing this within ${n} days. That is its own published period, not a number set by law.`,
    clockTitle: "The legal clock",
    clockRegion: "Day by day, from the day your request arrived",
    legendPast: "Days gone",
    legendToday: "Today",
    legendDeadline: "Deadline",
    legendStage: "A stage was stamped",
    simulated: (seconds: number) => `Simulated time: 1 day = ${seconds} s`,
    stagesTitle: "Stages",
    notYet: "Not yet",
    dayN: (n: number) => `Day ${n}`,
    outcomeTitle: "What happened to your data",
    erasedTitle: "Erased",
    keptTitle: "Kept for now",
    erasedOn: (date: string) => `Erased ${date}`,
    eraseBy: (date: string) => `To be erased by ${date}`,
    breadcrumb: "You are here",
    notFoundTitle: "We couldn’t find that page",
    notFoundBody:
      "The address may be mistyped, or the request number may belong to someone else’s account.",
    backHome: "Go to the Privacy Centre",

    // Live mode: sign in by emailed code (journey.md §6.3)
    signInTitle: "Sign in to see your choices",
    signInLede: "We’ll email you a 6-digit code. There’s no password.",
    emailLabel: "Email address",
    sendCode: "Email me a code",
    sending: "Sending…",
    codeLabel: "6-digit code",
    codeSent: (email: string) =>
      `We sent a code to ${email}. It works for 10 minutes.`,
    verifyCode: "Sign in",
    checking: "Checking…",
    otherEmail: "Use a different email",
    errEmail: "Enter an email address like name@example.com.",
    errCode: "That code didn’t work. Check it, or ask for a new one.",
    errTooMany:
      "Too many codes were asked for. Wait 15 minutes, then try again.",
    errNetwork:
      "We couldn’t reach the Privacy Centre. Check your connection and try again.",
    signOut: "Sign out",
    signInToChoose: "Sign in to choose",
    signInPrompt:
      "Sign in to see and change your choices, and to make requests.",
    loadingChoices: "Loading your choices…",
    noReceiptYet:
      "Your receipts print here after you sign in and make a choice.",
    saveFailed:
      "That change wasn’t saved. Check your connection and try again.",
    noRequests: "You haven’t made any requests yet.",
    eraseAsk: "Ask us to erase your data",
    eraseConfirmTitle: "Erase your data?",
    eraseConfirmBody:
      "We’ll erase what we’re allowed to. Some records, like consultation notes, may have to be kept for a time by law; your receipt will list them and when they go.",
    eraseConfirm: "Yes, erase my data",
    eraseCancel: "Keep my data",
    eraseSent: (id: string) => `Request ${id} received.`,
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

    languageLabel: "भाषा",

    requestsTitle: "आपके अनुरोध",
    requestsLede: "अपने डेटा के बारे में आपके किए अनुरोध, और हर एक कहाँ तक पहुँचा।",
    colRequest: "अनुरोध",
    colType: "प्रकार",
    colStatus: "चरण",
    colClock: "क़ानूनी घड़ी",
    requestType: {
      access: "डेटा देखने का अनुरोध",
      correction: "सुधार का अनुरोध",
      erasure: "डेटा मिटाने का अनुरोध",
      grievance: "शिकायत",
    },
    requestTitle: {
      access: "आपका डेटा देखने का अनुरोध",
      correction: "आपका सुधार का अनुरोध",
      erasure: "आपका डेटा मिटाने का अनुरोध",
      grievance: "आपकी शिकायत",
    },
    stage: {
      received: "मिला",
      verified: "पहचान की जाँच",
      sent: "सिस्टम को भेजा",
      evidence: "सबूत मिले",
      closed: "बंद",
    },
    requestNo: (id: string) => `अनुरोध ${id}`,
    daysLeft: (left: number, period: number) =>
      `${period} में से ${left} दिन बाकी`,
    closedOnDay: (day: number, period: number) =>
      `${period} में से दिन ${day} को बंद`,
    daysLate: (n: number) => `${n} दिन की देरी`,
    statementErased: (erased: number, kept: number) =>
      kept === 0
        ? `हमने आपके सभी ${erased} तरह के डेटा मिटा दिए।`
        : `हमने आपके ${erased} तरह के डेटा मिटा दिए। ${kept} तरह का डेटा अभी रखना ज़रूरी है।`,
    statementOpen: (day: number, period: number, by: string) =>
      `आज ${period} में से दिन ${day} है। ${by} तक आपको जवाब मिलेगा।`,
    statementLate: (n: number, by: string) =>
      `इसमें ${n} दिन की देरी है। हमें ${by} तक जवाब देना था।`,
    statementClosed: (day: number, period: number) =>
      `${period} में से दिन ${day} को बंद हुआ।`,
    receivedLabel: "मिला",
    dueLabel: "जवाब की आख़िरी तारीख़",
    periodGrievance: (n: number) =>
      `{org} शिकायतों का जवाब ${n} दिन में देता है। यह उसकी घोषित अवधि है; डीपीडीपी नियम, 2025 इसकी सीमा 90 दिन रखते हैं (नियम 14(3))।`,
    periodOther: (n: number) =>
      `{org} ने इसे ${n} दिन में पूरा करने का वादा किया है। यह उसकी अपनी घोषित अवधि है, क़ानून की तय की हुई नहीं।`,
    clockTitle: "क़ानूनी घड़ी",
    clockRegion: "अनुरोध मिलने के दिन से, दिन-ब-दिन",
    legendPast: "बीते दिन",
    legendToday: "आज",
    legendDeadline: "आख़िरी तारीख़",
    legendStage: "किसी चरण पर मुहर लगी",
    simulated: (seconds: number) => `सिमुलेटेड समय: 1 दिन = ${seconds} सेकंड`,
    stagesTitle: "चरण",
    notYet: "अभी नहीं",
    dayN: (n: number) => `दिन ${n}`,
    outcomeTitle: "आपके डेटा के साथ क्या हुआ",
    erasedTitle: "मिटाया गया",
    keptTitle: "अभी रखा गया",
    erasedOn: (date: string) => `${date} को मिटाया`,
    eraseBy: (date: string) => `${date} तक मिटा दिया जाएगा`,
    breadcrumb: "आप यहाँ हैं",
    notFoundTitle: "यह पेज नहीं मिला",
    notFoundBody:
      "हो सकता है पता ग़लत लिखा गया हो, या अनुरोध क्रमांक किसी और के खाते का हो।",
    backHome: "प्राइवेसी सेंटर पर जाएँ",

    signInTitle: "अपनी पसंद देखने के लिए साइन इन करें",
    signInLede: "हम आपको 6 अंकों का कोड ईमेल करेंगे। कोई पासवर्ड नहीं है।",
    emailLabel: "ईमेल पता",
    sendCode: "मुझे कोड ईमेल करें",
    sending: "भेजा जा रहा है…",
    codeLabel: "6 अंकों का कोड",
    codeSent: (email: string) =>
      `हमने ${email} पर कोड भेजा है। यह 10 मिनट तक काम करेगा।`,
    verifyCode: "साइन इन करें",
    checking: "जाँच हो रही है…",
    otherEmail: "दूसरा ईमेल इस्तेमाल करें",
    errEmail: "name@example.com जैसा ईमेल पता डालें।",
    errCode: "यह कोड काम नहीं किया। उसे जाँचें, या नया कोड मँगाएँ।",
    errTooMany: "बहुत सारे कोड मँगाए गए। 15 मिनट रुकें, फिर कोशिश करें।",
    errNetwork:
      "प्राइवेसी सेंटर से संपर्क नहीं हो पाया। अपना कनेक्शन जाँचें और फिर कोशिश करें।",
    signOut: "साइन आउट करें",
    signInToChoose: "चुनने के लिए साइन इन करें",
    signInPrompt: "अपनी पसंद देखने, बदलने और अनुरोध करने के लिए साइन इन करें।",
    loadingChoices: "आपकी पसंद लोड हो रही है…",
    noReceiptYet: "साइन इन करके कोई फ़ैसला करने पर आपकी रसीदें यहाँ प्रिंट होंगी।",
    saveFailed: "यह बदलाव सेव नहीं हुआ। अपना कनेक्शन जाँचें और फिर कोशिश करें।",
    noRequests: "आपने अभी तक कोई अनुरोध नहीं किया है।",
    eraseAsk: "हमसे अपना डेटा मिटाने को कहें",
    eraseConfirmTitle: "अपना डेटा मिटाएँ?",
    eraseConfirmBody:
      "हम वह सब मिटा देंगे जिसकी हमें अनुमति है। कुछ रिकॉर्ड, जैसे परामर्श के नोट्स, क़ानून के तहत कुछ समय तक रखने पड़ सकते हैं; आपकी रसीद में वे और उनके मिटने की तारीख़ लिखी होगी।",
    eraseConfirm: "हाँ, मेरा डेटा मिटाएँ",
    eraseCancel: "मेरा डेटा रहने दें",
    eraseSent: (id: string) => `अनुरोध ${id} मिल गया।`,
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
