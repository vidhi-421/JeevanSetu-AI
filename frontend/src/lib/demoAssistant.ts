/** Client-side copy of the backend's deterministic demo responder, used only when the API is unreachable. */
const KB = {
  trapped: { en: "Move to the highest floor or roof. Do not enter flowing water. Signal with a bright cloth or torch. Call 112.", hi: "सबसे ऊँची मंज़िल या छत पर जाएँ। बहते पानी में न उतरें। चमकीले कपड़े या टॉर्च से संकेत दें। 112 पर कॉल करें।" },
  contacts: { en: "112 National Emergency · 1078 NDMA Disaster Helpline · 108 Ambulance · 101 Fire.", hi: "112 राष्ट्रीय आपातकाल · 1078 NDMA आपदा हेल्पलाइन · 108 एम्बुलेंस · 101 फ़ायर।" },
  water: { en: "Drink only boiled, chlorinated or sealed bottled water. Floodwater is contaminated.", hi: "केवल उबला, क्लोरीन युक्त या सील बंद पानी पिएँ। बाढ़ का पानी दूषित होता है।" },
};
const R = {
  report: { en: "I can help you prepare an emergency report. Please share your location, how many people are with you, and whether anyone is injured, trapped, elderly, pregnant or has a disability. You will review the report before it is submitted.", hi: "मैं आपातकालीन रिपोर्ट तैयार करने में मदद कर सकता हूँ। कृपया अपना स्थान, आपके साथ कितने लोग हैं, और क्या कोई घायल, फंसा हुआ, बुज़ुर्ग, गर्भवती या दिव्यांग है — यह बताएं। सबमिट करने से पहले आप रिपोर्ट की समीक्षा करेंगे।" },
  shelter: { en: "Open the Nearby Relief Shelters page to see shelters registered in JeevanSetu. Capacity there is only what administrators recorded — confirm with local authorities.", hi: "JeevanSetu में दर्ज राहत शिविर देखने के लिए 'राहत शिविर' पेज खोलें। क्षमता केवल प्रशासकों द्वारा दर्ज जानकारी है।" },
  status: { en: "Open 'My Reports' to see the backend-confirmed status and timeline of each report.", hi: "अपनी रिपोर्ट की पुष्टि की गई स्थिति देखने के लिए 'मेरी रिपोर्ट' खोलें।" },
  fallback: { en: "I can help with reporting a flood emergency, finding relief shelters, tracking your report and safety guidance. What do you need?", hi: "मैं बाढ़ आपातकाल की रिपोर्ट, राहत शिविर, रिपोर्ट ट्रैकिंग और सुरक्षा जानकारी में मदद कर सकता हूँ। आपको क्या चाहिए?" },
};
const KEYS: [string, string[]][] = [
  ["report", ["report", "help", "madad", "मदद", "पानी भर", "flood", "trapped", "फंस", "rescue", "बचाव"]],
  ["shelter", ["shelter", "camp", "आश्रय", "शिविर", "relief"]],
  ["status", ["status", "track", "स्थिति"]],
  ["contacts", ["contact", "number", "call", "112", "नंबर"]],
  ["water", ["drinking", "पीने"]],
];

export function localDemoReply(message: string, language: string) {
  const lower = message.toLowerCase();
  const lang = language === "hi" || /[\u0900-\u097F]/.test(message) ? "hi" : "en";
  const intent = KEYS.find(([, ws]) => ws.some((w) => lower.includes(w)))?.[0] ?? "fallback";
  let text: string;
  if (intent === "contacts" || intent === "water") text = KB[intent][lang];
  else text = R[intent as keyof typeof R][lang];
  if (intent === "report" && /trapped|फंस|roof|छत/.test(lower)) text += `\n\n${KB.trapped[lang]}`;
  const action = intent === "report" ? "prepare_report" : intent === "shelter" ? "open_shelters" : intent === "status" ? "open_reports" : null;
  return { reply: text, intent, suggested_action: action, provider: "local-demo (backend unreachable)", is_demo: true, sources: [] as { id: string; title: string; content: string }[] };
}
