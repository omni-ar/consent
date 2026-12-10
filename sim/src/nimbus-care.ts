import { Notice, type HandlerConfig } from "@consent/contracts";

/**
 * The fictional demo customer, "Nimbus Care" (journey.md §10): its notice and
 * the handlers that own its data. Shared by the Privacy Centre prototype, the
 * data-plane stack and the demo clinic. Shaped exactly like the contracts.
 * The customer's name lives only here (Q6: rename pending).
 *
 * Hindi copy is written, not machine-translated, and still needs a fluent
 * reviewer before it ships (DESIGN.md §9).
 */
export const CUSTOMER = { en: "Nimbus Care", hi: "निंबस केयर" } as const;

const name = CUSTOMER;

export const notice: Notice = Notice.parse({
  tenantId: "nimbus-care",
  version: "v001",
  publishedAt: "2026-11-01T04:30:00.000Z",
  fiduciary: {
    name: name.en,
    grievanceEmail: "grievance@nimbus-care.example",
  },
  // The fictional customer's own published periods. Grievances are capped at
  // 90 days by Rule 14(3); the others are its commitment, not a legal number.
  responsePeriods: { access: 30, correction: 30, erasure: 30, grievance: 30 },
  purposes: [
    {
      id: "consultations",
      name: { en: "Online consultations", hi: "ऑनलाइन परामर्श" },
      why: {
        en: "So a doctor can see your symptoms and history, advise you and write prescriptions.",
        hi: "ताकि डॉक्टर आपके लक्षण और पिछला इलाज देखकर सलाह दे सकें और दवा लिख सकें।",
      },
      dataItems: [
        { en: "name", hi: "नाम" },
        { en: "phone number", hi: "फ़ोन नंबर" },
        { en: "date of birth", hi: "जन्म तिथि" },
        { en: "symptoms you describe", hi: "आपके बताए लक्षण" },
        { en: "consultation notes", hi: "परामर्श के नोट्स" },
        { en: "prescriptions", hi: "दवा की पर्चियाँ" },
      ],
      // VERIFY: medical-record retention period (NMC/IMC regulations), journey.md §4.
      retention: {
        en: "Consultation notes and prescriptions: 3 years after your last consultation, because medical record rules require it. Everything else is erased when you withdraw.",
        hi: "परामर्श के नोट्स और दवा की पर्चियाँ: आपके आख़िरी परामर्श के बाद 3 साल तक, क्योंकि चिकित्सा रिकॉर्ड के नियम ऐसा कहते हैं। बाकी सब सहमति वापस लेने पर मिटा दिया जाता है।",
      },
      ifWithdrawn: {
        en: "You can’t book new consultations. Past records stay for the time above, then they’re erased.",
        hi: "आप नए परामर्श बुक नहीं कर पाएँगे। पुराने रिकॉर्ड ऊपर बताए समय तक रहेंगे, फिर मिटा दिए जाएँगे।",
      },
      exactWording: {
        en: `${name.en} processes your name, phone number, date of birth, the symptoms you report, consultation notes and prescriptions to provide teleconsultations with registered medical practitioners. Records of consultations are retained for three years from the date of the last consultation in accordance with applicable medical record-keeping obligations, and erased thereafter.`,
        hi: `${name.hi} पंजीकृत चिकित्सकों से टेलीपरामर्श उपलब्ध कराने के लिए आपका नाम, फ़ोन नंबर, जन्म तिथि, आपके बताए लक्षण, परामर्श के नोट्स और दवा की पर्चियाँ प्रोसेस करता है। परामर्श के रिकॉर्ड लागू चिकित्सा रिकॉर्ड नियमों के अनुसार आख़िरी परामर्श की तारीख़ से तीन साल तक रखे जाते हैं और उसके बाद मिटा दिए जाते हैं।`,
      },
    },
    {
      id: "reminders",
      name: {
        en: "Appointment and medicine reminders",
        hi: "अपॉइंटमेंट और दवा के रिमाइंडर",
      },
      why: {
        en: "To remind you by SMS or WhatsApp before an appointment and when a medicine is due.",
        hi: "अपॉइंटमेंट से पहले और दवा का समय होने पर आपको SMS या WhatsApp पर याद दिलाने के लिए।",
      },
      dataItems: [
        { en: "phone number", hi: "फ़ोन नंबर" },
        { en: "appointment times", hi: "अपॉइंटमेंट का समय" },
        { en: "medicine names and timings", hi: "दवाओं के नाम और समय" },
      ],
      retention: {
        en: "While reminders are on. Erased within 30 days of turning them off.",
        hi: "जब तक रिमाइंडर चालू हैं। बंद करने के 30 दिन के अंदर मिटा दिया जाता है।",
      },
      ifWithdrawn: {
        en: "Reminders stop. Your consultations aren’t affected.",
        hi: "रिमाइंडर बंद हो जाएँगे। आपके परामर्श पर कोई असर नहीं पड़ेगा।",
      },
      exactWording: {
        en: `${name.en} processes your phone number, appointment times and medication schedules to send reminders by SMS or WhatsApp through its messaging provider. This data is erased within 30 days after you withdraw consent.`,
        hi: `${name.hi} अपने मैसेजिंग प्रदाता के ज़रिए SMS या WhatsApp पर रिमाइंडर भेजने के लिए आपका फ़ोन नंबर, अपॉइंटमेंट का समय और दवा का शेड्यूल प्रोसेस करता है। सहमति वापस लेने के 30 दिन के अंदर यह डेटा मिटा दिया जाता है।`,
      },
    },
    {
      id: "analytics",
      name: { en: "Improving the app", hi: "ऐप को बेहतर बनाना" },
      why: {
        en: "To find screens that are slow or confusing, using records that don’t carry your name.",
        hi: "यह पता लगाने के लिए कि कौन-सी स्क्रीन धीमी या उलझन भरी है, ऐसे रिकॉर्ड से जिनमें आपका नाम नहीं होता।",
      },
      dataItems: [
        { en: "screens you open", hi: "आपकी खोली गई स्क्रीन" },
        { en: "device type and app version", hi: "डिवाइस का प्रकार और ऐप वर्ज़न" },
        { en: "approximate city", hi: "अनुमानित शहर" },
      ],
      retention: {
        en: "13 months, then erased.",
        hi: "13 महीने, फिर मिटा दिया जाता है।",
      },
      ifWithdrawn: {
        en: "Nothing changes for you. We stop recording how you use the app.",
        hi: "आपके लिए कुछ नहीं बदलेगा। हम यह दर्ज करना बंद कर देंगे कि आप ऐप कैसे इस्तेमाल करते हैं।",
      },
      exactWording: {
        en: `${name.en} processes pseudonymous usage events (screens viewed, device type, app version and approximate city derived from IP address) to measure and improve the performance and usability of its app. Usage events are retained for 13 months.`,
        hi: `${name.hi} अपने ऐप का प्रदर्शन और इस्तेमाल में आसानी मापने और सुधारने के लिए छद्मनाम वाले इस्तेमाल के रिकॉर्ड (देखी गई स्क्रीन, डिवाइस का प्रकार, ऐप वर्ज़न और IP पते से निकाला गया अनुमानित शहर) प्रोसेस करता है। ये रिकॉर्ड 13 महीने तक रखे जाते हैं।`,
      },
    },
    {
      id: "marketing",
      name: {
        en: "Health tips and offers",
        hi: "सेहत से जुड़ी सलाह और ऑफ़र",
      },
      why: {
        en: "To email you health tips and offers on check-ups. Never shared with other companies.",
        hi: "आपको सेहत से जुड़ी सलाह और जाँच पर ऑफ़र ईमेल करने के लिए। किसी दूसरी कंपनी के साथ कभी साझा नहीं किया जाता।",
      },
      dataItems: [
        { en: "name", hi: "नाम" },
        { en: "email address", hi: "ईमेल पता" },
        { en: "age range", hi: "उम्र का दायरा" },
      ],
      retention: {
        en: "Until you turn this off. Erased within 30 days after that.",
        hi: "जब तक आप इसे बंद नहीं करते। उसके बाद 30 दिन के अंदर मिटा दिया जाता है।",
      },
      ifWithdrawn: {
        en: "These emails stop. Nothing else changes.",
        hi: "ये ईमेल आना बंद हो जाएँगे। और कुछ नहीं बदलेगा।",
      },
      exactWording: {
        en: `${name.en} processes your name, email address and age range to send you health information and offers relating to its own services. This data is not disclosed to third parties for their marketing, and is erased within 30 days after you withdraw consent.`,
        hi: `${name.hi} अपनी सेवाओं से जुड़ी सेहत की जानकारी और ऑफ़र भेजने के लिए आपका नाम, ईमेल पता और उम्र का दायरा प्रोसेस करता है। यह डेटा दूसरी कंपनियों को उनकी मार्केटिंग के लिए नहीं दिया जाता, और सहमति वापस लेने के 30 दिन के अंदर मिटा दिया जाता है।`,
      },
    },
  ],
});

/**
 * The demo clinic's handlers (apps/demo-clinic). Each owns some data and
 * answers erasure webhooks with evidence: the account and messaging data is
 * erased; consultation records are kept under medical-record retention.
 */
export function nimbusHandlers(baseUrl: string): HandlerConfig[] {
  const at = (id: string) =>
    `${baseUrl.replace(/\/$/, "")}/api/consent-hooks/${id}`;
  return [
    {
      handlerId: "accounts",
      url: at("accounts"),
      categories: ["account", "profile"],
    },
    { handlerId: "analytics", url: at("analytics"), categories: ["usage"] },
    { handlerId: "messaging", url: at("messaging"), categories: ["reminders"] },
    { handlerId: "ehr", url: at("ehr"), categories: ["consultation-records"] },
  ];
}
