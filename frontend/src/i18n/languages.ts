export type Coverage = "complete" | "partial" | "planned";

export interface Language {
  code: string;
  english: string;
  native: string;
  group: "Priority" | "North" | "East & North-East" | "West" | "South" | "Classical & Other";
  scheduled: boolean;
  ui: Coverage;
  /** Chat: deterministic demo provider answers en/hi; others fall back with a notice. */
  chat: "demo" | "fallback";
  /** BCP-47 tag for browser speech APIs; availability still depends on the device. */
  speech: string | null;
  rtl?: boolean;
}

export const LANGUAGES: Language[] = [
  { code: "hi", english: "Hindi", native: "हिन्दी", group: "Priority", scheduled: true, ui: "complete", chat: "demo", speech: "hi-IN" },
  { code: "en", english: "English", native: "English", group: "Priority", scheduled: false, ui: "complete", chat: "demo", speech: "en-IN" },
  { code: "hinglish", english: "Hinglish", native: "Hinglish", group: "Priority", scheduled: false, ui: "planned", chat: "demo", speech: "en-IN" },
  { code: "gu", english: "Gujarati", native: "ગુજરાતી", group: "West", scheduled: true, ui: "partial", chat: "fallback", speech: "gu-IN" },
  { code: "mr", english: "Marathi", native: "मराठी", group: "West", scheduled: true, ui: "partial", chat: "fallback", speech: "mr-IN" },
  { code: "bn", english: "Bengali", native: "বাংলা", group: "East & North-East", scheduled: true, ui: "partial", chat: "fallback", speech: "bn-IN" },
  { code: "ta", english: "Tamil", native: "தமிழ்", group: "South", scheduled: true, ui: "partial", chat: "fallback", speech: "ta-IN" },
  { code: "te", english: "Telugu", native: "తెలుగు", group: "South", scheduled: true, ui: "partial", chat: "fallback", speech: "te-IN" },
  { code: "or", english: "Odia", native: "ଓଡ଼ିଆ", group: "East & North-East", scheduled: true, ui: "planned", chat: "fallback", speech: "or-IN" },
  { code: "as", english: "Assamese", native: "অসমীয়া", group: "East & North-East", scheduled: true, ui: "planned", chat: "fallback", speech: "as-IN" },
  { code: "pa", english: "Punjabi", native: "ਪੰਜਾਬੀ", group: "North", scheduled: true, ui: "planned", chat: "fallback", speech: "pa-IN" },
  { code: "kn", english: "Kannada", native: "ಕನ್ನಡ", group: "South", scheduled: true, ui: "planned", chat: "fallback", speech: "kn-IN" },
  { code: "ml", english: "Malayalam", native: "മലയാളം", group: "South", scheduled: true, ui: "planned", chat: "fallback", speech: "ml-IN" },
  { code: "ur", english: "Urdu", native: "اردو", group: "North", scheduled: true, ui: "partial", chat: "fallback", speech: "ur-IN", rtl: true },
  { code: "brx", english: "Bodo", native: "बड़ो", group: "East & North-East", scheduled: true, ui: "planned", chat: "fallback", speech: null },
  { code: "doi", english: "Dogri", native: "डोगरी", group: "North", scheduled: true, ui: "planned", chat: "fallback", speech: null },
  { code: "ks", english: "Kashmiri", native: "कॉशुर", group: "North", scheduled: true, ui: "planned", chat: "fallback", speech: null },
  { code: "kok", english: "Konkani", native: "कोंकणी", group: "West", scheduled: true, ui: "planned", chat: "fallback", speech: null },
  { code: "mai", english: "Maithili", native: "मैथिली", group: "East & North-East", scheduled: true, ui: "planned", chat: "fallback", speech: null },
  { code: "mni", english: "Manipuri", native: "মৈতৈলোন্", group: "East & North-East", scheduled: true, ui: "planned", chat: "fallback", speech: null },
  { code: "ne", english: "Nepali", native: "नेपाली", group: "East & North-East", scheduled: true, ui: "planned", chat: "fallback", speech: "ne-NP" },
  { code: "sa", english: "Sanskrit", native: "संस्कृतम्", group: "Classical & Other", scheduled: true, ui: "planned", chat: "fallback", speech: null },
  { code: "sat", english: "Santali", native: "ᱥᱟᱱᱛᱟᱲᱤ", group: "East & North-East", scheduled: true, ui: "planned", chat: "fallback", speech: null },
  { code: "sd", english: "Sindhi", native: "سنڌي", group: "West", scheduled: true, ui: "planned", chat: "fallback", speech: null, rtl: true },
  { code: "bho", english: "Bhojpuri", native: "भोजपुरी", group: "North", scheduled: false, ui: "planned", chat: "fallback", speech: null },
  { code: "raj", english: "Rajasthani", native: "राजस्थानी", group: "North", scheduled: false, ui: "planned", chat: "fallback", speech: null },
  { code: "mwr", english: "Marwari", native: "मारवाड़ी", group: "North", scheduled: false, ui: "planned", chat: "fallback", speech: null },
  { code: "awa", english: "Awadhi", native: "अवधी", group: "North", scheduled: false, ui: "planned", chat: "fallback", speech: null },
  { code: "hne", english: "Chhattisgarhi", native: "छत्तीसगढ़ी", group: "North", scheduled: false, ui: "planned", chat: "fallback", speech: null },
  { code: "bgc", english: "Haryanvi", native: "हरियाणवी", group: "North", scheduled: false, ui: "planned", chat: "fallback", speech: null },
  { code: "mag", english: "Magahi", native: "मगही", group: "East & North-East", scheduled: false, ui: "planned", chat: "fallback", speech: null },
  { code: "gbm", english: "Garhwali", native: "गढ़वळि", group: "North", scheduled: false, ui: "planned", chat: "fallback", speech: null },
  { code: "kfy", english: "Kumaoni", native: "कुमाऊँनी", group: "North", scheduled: false, ui: "planned", chat: "fallback", speech: null },
  { code: "tcy", english: "Tulu", native: "ತುಳು", group: "South", scheduled: false, ui: "planned", chat: "fallback", speech: null },
  { code: "kha", english: "Khasi", native: "Khasi", group: "East & North-East", scheduled: false, ui: "planned", chat: "fallback", speech: null },
  { code: "lus", english: "Mizo", native: "Mizo ṭawng", group: "East & North-East", scheduled: false, ui: "planned", chat: "fallback", speech: null },
  { code: "grt", english: "Garo", native: "A·chik", group: "East & North-East", scheduled: false, ui: "planned", chat: "fallback", speech: null },
  { code: "trp", english: "Kokborok", native: "Kokborok", group: "East & North-East", scheduled: false, ui: "planned", chat: "fallback", speech: null },
];

export const languageByCode = (code: string) => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[1];
