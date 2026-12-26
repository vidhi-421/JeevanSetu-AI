import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en";
import hi from "./hi";
import { partial } from "./partial";
import { languageByCode } from "./languages";

const LANG_KEY = "jeevansetu.language";
const RECENT_KEY = "jeevansetu.language.recent";

const resources: Record<string, { translation: object }> = { en: { translation: en }, hi: { translation: hi } };
for (const [code, messages] of Object.entries(partial)) resources[code] = { translation: messages };

export const initialLanguage = localStorage.getItem(LANG_KEY) ?? "en";

i18n.use(initReactI18next).init({
  resources,
  lng: initialLanguage,
  fallbackLng: { hinglish: ["en"], default: ["en"] },
  interpolation: { escapeValue: false },
  returnNull: false,
});

export function applyDocumentLanguage(code: string) {
  const lang = languageByCode(code);
  // Only flip direction when the interface actually has translated content for that script.
  document.documentElement.dir = lang.rtl && lang.ui !== "planned" ? "rtl" : "ltr";
  document.documentElement.lang = code === "hinglish" ? "hi-Latn" : code;
}

export function setLanguage(code: string) {
  localStorage.setItem(LANG_KEY, code);
  const recent = getRecentLanguages().filter((c) => c !== code);
  localStorage.setItem(RECENT_KEY, JSON.stringify([code, ...recent].slice(0, 4)));
  i18n.changeLanguage(code);
  applyDocumentLanguage(code);
}

export function getRecentLanguages(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
  } catch {
    return [];
  }
}

applyDocumentLanguage(initialLanguage);
export default i18n;
