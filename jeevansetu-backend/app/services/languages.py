"""Multilingual registry (38 languages: 22 scheduled + EN + Hinglish + 14 regional),
deterministic script/Roman language detection, and offline emergency field extraction.

Zero external API calls are made here.
"""

import re
from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class LanguageSpec:
    code: str
    english: str
    native: str
    scheduled: bool
    speech_bcp47: str | None
    gemini_support: str  # "supported" | "limited"
    demo_offline: str  # "full" | "fallback"
    rtl: bool = False


# Exact 1:1 parity with frontend/src/i18n/languages.ts (38 languages).
LANGUAGES: tuple[LanguageSpec, ...] = (
    # Priority (3)
    LanguageSpec("hi", "Hindi", "हिन्दी", True, "hi-IN", "supported", "full"),
    LanguageSpec("en", "English", "English", False, "en-IN", "supported", "full"),
    LanguageSpec("hinglish", "Hinglish", "Hinglish", False, "en-IN", "supported", "fallback"),
    # Remaining 21 scheduled Indian languages
    LanguageSpec("as", "Assamese", "অসমীয়া", True, "as-IN", "supported", "fallback"),
    LanguageSpec("bn", "Bengali", "বাংলা", True, "bn-IN", "supported", "fallback"),
    LanguageSpec("brx", "Bodo", "बड़ो", True, None, "limited", "fallback"),
    LanguageSpec("doi", "Dogri", "डोगरी", True, None, "limited", "fallback"),
    LanguageSpec("gu", "Gujarati", "ગુજરાતી", True, "gu-IN", "supported", "fallback"),
    LanguageSpec("kn", "Kannada", "ಕನ್ನಡ", True, "kn-IN", "supported", "fallback"),
    LanguageSpec("ks", "Kashmiri", "कॉशुर", True, None, "limited", "fallback"),
    LanguageSpec("kok", "Konkani", "कोंकणी", True, None, "limited", "fallback"),
    LanguageSpec("mai", "Maithili", "मैथिली", True, None, "limited", "fallback"),
    LanguageSpec("ml", "Malayalam", "മലയാളം", True, "ml-IN", "supported", "fallback"),
    LanguageSpec("mni", "Manipuri", "মৈতৈলোন্", True, None, "limited", "fallback"),
    LanguageSpec("mr", "Marathi", "मराठी", True, "mr-IN", "supported", "fallback"),
    LanguageSpec("ne", "Nepali", "नेपाली", True, "ne-NP", "supported", "fallback"),
    LanguageSpec("or", "Odia", "ଓଡ଼ିଆ", True, "or-IN", "supported", "fallback"),
    LanguageSpec("pa", "Punjabi", "ਪੰਜਾਬੀ", True, "pa-IN", "supported", "fallback"),
    LanguageSpec("sa", "Sanskrit", "संस्कृतम्", True, None, "limited", "fallback"),
    LanguageSpec("sat", "Santali", "ᱥᱟᱱᱛᱟᱲᱤ", True, None, "limited", "fallback"),
    LanguageSpec("sd", "Sindhi", "سنڌي", True, None, "limited", "fallback", rtl=True),
    LanguageSpec("ta", "Tamil", "தமிழ்", True, "ta-IN", "supported", "fallback"),
    LanguageSpec("te", "Telugu", "తెలుగు", True, "te-IN", "supported", "fallback"),
    LanguageSpec("ur", "Urdu", "اردو", True, "ur-IN", "supported", "fallback", rtl=True),
    # 14 additional regional languages preserved from frontend
    LanguageSpec("bho", "Bhojpuri", "भोजपुरी", False, None, "limited", "fallback"),
    LanguageSpec("raj", "Rajasthani", "राजस्थानी", False, None, "limited", "fallback"),
    LanguageSpec("mwr", "Marwari", "मारवाड़ी", False, None, "limited", "fallback"),
    LanguageSpec("awa", "Awadhi", "अवधी", False, None, "limited", "fallback"),
    LanguageSpec("hne", "Chhattisgarhi", "छत्तीसगढ़ी", False, None, "limited", "fallback"),
    LanguageSpec("bgc", "Haryanvi", "हरियाणवी", False, None, "limited", "fallback"),
    LanguageSpec("mag", "Magahi", "मगही", False, None, "limited", "fallback"),
    LanguageSpec("gbm", "Garhwali", "गढ़वळि", False, None, "limited", "fallback"),
    LanguageSpec("kfy", "Kumaoni", "कुमाऊँनी", False, None, "limited", "fallback"),
    LanguageSpec("tcy", "Tulu", "ತುಳು", False, None, "limited", "fallback"),
    LanguageSpec("kha", "Khasi", "Khasi", False, None, "limited", "fallback"),
    LanguageSpec("lus", "Mizo", "Mizo ṭawng", False, None, "limited", "fallback"),
    LanguageSpec("grt", "Garo", "A·chik", False, None, "limited", "fallback"),
    LanguageSpec("trp", "Kokborok", "Kokborok", False, None, "limited", "fallback"),
)

LANGUAGE_MAP: dict[str, LanguageSpec] = {spec.code: spec for spec in LANGUAGES}
SUPPORTED_LANGUAGE_CODES: frozenset[str] = frozenset(LANGUAGE_MAP)
LANGUAGE_CODE_PATTERN = "^(" + "|".join(re.escape(c) for c in sorted(LANGUAGE_MAP)) + ")$"


def get_language(code: str | None) -> LanguageSpec:
    if code and code in LANGUAGE_MAP:
        return LANGUAGE_MAP[code]
    return LANGUAGE_MAP["en"]


# Unicode script ranges for instant, zero-API native script detection.
_SCRIPT_RANGES: tuple[tuple[str, str], ...] = (
    ("devanagari", r"[\u0900-\u097F]"),
    ("bengali", r"[\u0980-\u09FF]"),
    ("gurmukhi", r"[\u0A00-\u0A7F]"),
    ("gujarati", r"[\u0A80-\u0AFF]"),
    ("odia", r"[\u0B00-\u0B7F]"),
    ("tamil", r"[\u0B80-\u0BFF]"),
    ("telugu", r"[\u0C00-\u0C7F]"),
    ("kannada", r"[\u0C80-\u0CFF]"),
    ("malayalam", r"[\u0D00-\u0D7F]"),
    ("arabic", r"[\u0600-\u06FF\u0750-\u077F]"),
    ("ol_chiki", r"[\u1C50-\u1C7F]"),
    ("meetei_mayek", r"[\uABC0-\uABFF]"),
)
_SCRIPT_COMPILED = [(name, re.compile(pat)) for name, pat in _SCRIPT_RANGES]
_LATIN_RE = re.compile(r"[A-Za-z]")

# Distinctive native markers for shared scripts (Devanagari, Bengali/Assamese, Perso-Arabic).
_SINDHI_CHARS = set("ٻڄڏڌڳڻڙڦڀٿٺ")
_ASSAMESE_CHARS = set("ৰৱ")
_DEVANAGARI_HINTS: dict[str, tuple[str, ...]] = {
    "hi": ("मेरे", "मेरा", "मेरी", "में", "है", "हैं", "चाहिए", "गया", "गयी", "कहाँ", "कृपया", "फंसे", "फँसे", "मदद"),
    "mr": ("आहे", "आहेत", "नाही", "मला", "माझ्या", "माझे", "घरात", "पाणी", "पूर", "वाचवा", "आम्ही", "अडकलो", "जखमी", "कुठे"),
    "ne": ("छ", "छैन", "छन्", "मलाई", "मेरो", "हामी", "बाढी", "सहयोग", "पर्‍यो", "गर्नुहोस्", "उद्धार", "बचाउनुहोस्", "घाइते"),
    "sa": ("अस्ति", "सन्ति", "सहायताम्", "जलप्लावनम्", "गृहे", "रक्षतु", "मम", "अहम्"),
    "mai": ("अछि", "छी", "हमर", "हमरा", "बाढ़ि", "मदति", "बचाउ", "कतेक"),
    "bho": ("बा", "बानी", "हमार", "हमके", "बाढ़", "बचाव", "रउआ", "काहाँ"),
    "mag": ("गेल", "हमर", "बाढ़", "बचाव"),
    "hne": ("मोर", "गे", "बाढ़"),
    "doi": ("ऐ", "नें", "साढ़े", "तुस"),
    "kok": ("आसा", "म्हजो", "उदक", "मजत"),
    "brx": ("दं", "आं", "दै", "हेफाजाब"),
    "raj": ("छै", "म्हारो", "म्हाने", "पाणी"),
}

# Roman-script lexicons (including common emergency spellings/typos) for zero-cost detection.
_ROMAN_LEXICONS: dict[str, set[str]] = {
    "hinglish": {
        "mujhe", "mera", "mere", "meri", "hum", "ham", "ghar", "paani", "pani", "panni",
        "baadh", "badh", "bhar", "gaya", "gayi", "madad", "madat", "maddad", "bachao",
        "bchao", "fanse", "fase", "phanse", "phans", "chhat", "chat", "uppar", "upar",
        "log", "buzurg", "bujurg", "ghayal", "chahiye", "chaiye", "kahan", "kaha", "hai",
        "hain", "karo", "nahi", "nhi", "shivir", "turant", "zyada", "aap", "koi", "kyun",
        "raha", "rahi", "please", "plz", "bhaiya", "jaldi",
    },
    "gu": {
        "maru", "mara", "mari", "ame", "gharma", "ghare", "pani", "paani", "pur", "poor",
        "bharyu", "bharai", "gayun", "gayu", "chhe", "che", "nathi", "madad", "madat",
        "bachavo", "bachao", "kyan", "kya", "loko", "dhaba", "agaashi", "agashi", "uppar",
        "fasaaya", "fasayela", "ghayal", "chhe", "krupa", "kari", "sath", "jarur", "salamati",
    },
    "mr": {
        "maza", "majha", "majhi", "majhya", "amhi", "gharat", "paus", "pur", "poor",
        "aahe", "ahe", "aahet", "nahi", "mala", "kute", "kuthe", "loka", "vachva",
        "vachava", "adaklo", "adakle", "jakhmi", "madat", "dhaba", "gachchivar", "krupaya",
        "sathi", "paani", "pani", "shirale", "bhare",
    },
    "bn": {
        "amar", "amader", "bari", "barite", "ghore", "bonna", "jol", "pani", "bachao",
        "bachan", "aache", "ache", "nei", "kothay", "kothai", "manush", "dorkar",
        "sahajjo", "sahajya", "atke", "aahoto", "chhat", "chade", "proyojon",
    },
    "ta": {
        "enna", "engal", "engaluku", "veetil", "veetla", "vellam", "thanni", "tanni",
        "udavi", "udhavi", "irukku", "irukkom", "illai", "illa", "enga", "makkal",
        "maadi", "madi", "kappathunga", "kappathu", "maatikittom", "kaayam", "mudiyala",
        "avasarama", "thevai", "venum",
    },
    "te": {
        "naku", "maa", "maaku", "intlo", "varada", "neellu", "neeru", "sahayam", "undi",
        "unnamu", "ledu", "ekkada", "mandi", "daba", "midha", "kapadandi", "chikkukuni",
        "gaayam", "kavali", "tvaraga",
    },
    "kn": {
        "nanna", "namma", "mane", "maneli", "neeru", "pravaaha", "pravaha", "sahaya",
        "ide", "idivi", "illa", "elli", "jana", "rakshisi", "sikkondu", "mahadi", "beku",
        "gaya", "bega",
    },
    "ml": {
        "ente", "njangal", "veettil", "vellam", "vellapokkam", "sahayam", "undu", "illa",
        "evide", "aalkkar", "rakshikku", "rakshikkane", "kudungi", "venam", "mukalil",
        "parikku", "pettennu",
    },
    "pa": {
        "mera", "mere", "sade", "ghar", "paani", "pani", "harh", "harr", "madad", "bachao",
        "hai", "nahi", "kitthe", "kithe", "loki", "chhat", "fase", "phse", "zakmi", "chahidi",
    },
    "ur": {
        "mera", "mere", "hamare", "ghar", "pani", "paani", "sailab", "madad", "bachao",
        "kahan", "hai", "hain", "nahin", "log", "chhat", "phanse", "zakhmi", "chahiye", "foran",
    },
    "as": {
        "mur", "amar", "ghorot", "banpani", "pani", "sohay", "hohai", "asa", "ase", "nai",
        "kot", "manuh", "bosaok", "atoki", "lagibo",
    },
    "or": {
        "mora", "ama", "ghare", "banya", "pani", "sahajya", "achi", "nahi", "kouthi",
        "loka", "raksha", "karantu", "phasei",
    },
    "ne": {
        "mero", "malai", "hami", "badhi", "pani", "sahayog", "bachaunu", "cha", "chaina",
        "kaha", "manis", "ghayite", "chhat",
    },
}

_ENGLISH_WORDS = {
    "the", "is", "are", "was", "were", "in", "on", "at", "my", "our", "we", "i",
    "help", "need", "water", "flood", "floodwater", "trapped", "stuck", "roof",
    "house", "home", "people", "elderly", "children", "injured", "injury", "medical",
    "emergency", "rescue", "shelter", "camp", "report", "status", "call", "number",
    "drinking", "electricity", "please", "what", "where", "how", "should", "do", "safe",
}


@dataclass
class LanguageDetection:
    code: str
    script: str  # "native" | "roman" | "mixed" | "unknown"
    confidence: float
    source: str  # "script" | "roman-lexicon" | "english" | "preferred"
    is_mixed: bool = False
    needs_clarification: bool = False


def detect_language(text: str, preferred_lang: str = "en") -> LanguageDetection:
    """Detect language, script, mixed-language usage, and uncertainty with zero API calls."""
    pref = get_language(preferred_lang).code
    cleaned = (text or "").strip()
    if not cleaned:
        return LanguageDetection(pref, "unknown", 0.0, "preferred", needs_clarification=True)

    # Count characters per script.
    counts: dict[str, int] = {}
    for name, rx in _SCRIPT_COMPILED:
        n = len(rx.findall(cleaned))
        if n:
            counts[name] = n
    latin_count = len(_LATIN_RE.findall(cleaned))
    total_alpha = sum(counts.values()) + latin_count
    if total_alpha == 0:
        return LanguageDetection(pref, "unknown", 0.1, "preferred", needs_clarification=True)

    # Mixed script check: substantial native script AND substantial Latin letters.
    is_mixed_script = bool(counts) and latin_count >= 3 and sum(counts.values()) >= 3

    if counts:
        top_script, top_count = max(counts.items(), key=lambda kv: kv[1])
        # Direct unique-script mappings
        direct = {
            "gujarati": "gu",
            "gurmukhi": "pa",
            "odia": "or",
            "tamil": "ta",
            "telugu": "te",
            "kannada": "kn",
            "malayalam": "ml",
            "ol_chiki": "sat",
            "meetei_mayek": "mni",
        }
        if top_script in direct:
            code = direct[top_script]
            conf = round(min(0.98, 0.72 + 0.25 * (top_count / total_alpha)), 2)
            return LanguageDetection(code, "mixed" if is_mixed_script else "native", conf, "script", is_mixed=is_mixed_script)

        if top_script == "bengali":
            is_as = any(ch in _ASSAMESE_CHARS for ch in cleaned) or pref == "as"
            code = "as" if is_as else "bn"
            return LanguageDetection(code, "mixed" if is_mixed_script else "native", 0.9 if any(ch in _ASSAMESE_CHARS for ch in cleaned) else 0.86, "script", is_mixed=is_mixed_script)

        if top_script == "arabic":
            if any(ch in _SINDHI_CHARS for ch in cleaned):
                code = "sd"
            elif pref in ("ur", "sd", "ks"):
                code = pref
            else:
                code = "ur"
            return LanguageDetection(code, "mixed" if is_mixed_script else "native", 0.88, "script", is_mixed=is_mixed_script)

        if top_script == "devanagari":
            dev_words = set(re.split(r"[\s,।!?;:.()\[\]{}\"'\-_/]+", cleaned))
            scores: dict[str, int] = {}
            for lang_code, markers in _DEVANAGARI_HINTS.items():
                score = sum(1 for mk in markers if mk in dev_words)
                if score:
                    scores[lang_code] = score
            if "ळ" in cleaned:
                scores["mr"] = scores.get("mr", 0) + 2
            if scores:
                best_code, best_score = max(scores.items(), key=lambda kv: (kv[1], 1 if kv[0] == pref else 0, 1 if kv[0] == "hi" else 0))
                if best_score >= 1:
                    return LanguageDetection(best_code, "mixed" if is_mixed_script else "native", min(0.94, 0.74 + 0.08 * best_score), "script", is_mixed=is_mixed_script)
            # If user explicitly selected a Devanagari language, keep it.
            if pref in ("hi", "mr", "ne", "sa", "mai", "bho", "doi", "kok", "brx", "raj", "mwr", "awa", "hne", "bgc", "mag", "gbm", "kfy"):
                return LanguageDetection(pref, "mixed" if is_mixed_script else "native", 0.85, "script", is_mixed=is_mixed_script)
            return LanguageDetection("hi", "mixed" if is_mixed_script else "native", 0.85, "script", is_mixed=is_mixed_script)

    # Pure Latin text — distinguish English vs Hinglish vs Roman-script regional languages.
    tokens = re.findall(r"[a-zA-Z]+", cleaned.lower())
    if not tokens:
        return LanguageDetection(pref, "unknown", 0.15, "preferred", needs_clarification=True)
    token_set = set(tokens)
    eng_score = len(token_set & _ENGLISH_WORDS)

    roman_scores: list[tuple[str, int]] = []
    for lang_code, lex in _ROMAN_LEXICONS.items():
        # Give tiny preference bonus if user already chose this language.
        hits = len(token_set & lex)
        if hits:
            roman_scores.append((lang_code, hits))
    roman_scores.sort(key=lambda kv: (kv[1], 1 if kv[0] == pref else 0, 1 if kv[0] == "hinglish" else 0), reverse=True)

    if roman_scores:
        best_lang, best_hits = roman_scores[0]
        # Pure English message should win if clearly English and only 1 shared loanword (e.g. "please", "pani").
        if eng_score >= best_hits + 2 and eng_score >= 3:
            return LanguageDetection("en", "roman", 0.86, "english", is_mixed=best_hits >= 1)
        # Prefer explicit regional language on tie with Hinglish/Urdu.
        tied_pref = next((lc for lc, sc in roman_scores if sc == best_hits and lc == pref), None)
        if tied_pref:
            best_lang = tied_pref
        is_mixed = eng_score >= 2 or (len(roman_scores) >= 2 and roman_scores[1][1] >= best_hits and best_hits >= 1)
        # Differentiate pure Hinglish vs Roman regional language cleanly.
        if best_lang == "hinglish":
            conf = round(min(0.92, 0.58 + 0.1 * best_hits), 2)
            return LanguageDetection("hinglish", "mixed" if is_mixed else "roman", conf, "roman-lexicon", is_mixed=is_mixed)
        if best_hits >= 2 or (best_hits == 1 and eng_score == 0 and pref == best_lang):
            conf = round(min(0.9, 0.56 + 0.11 * best_hits), 2)
            return LanguageDetection(best_lang, "mixed" if is_mixed else "roman", conf, "roman-lexicon", is_mixed=is_mixed)
        if best_hits >= 1 and eng_score <= 1:
            return LanguageDetection(best_lang, "roman", 0.55, "roman-lexicon", is_mixed=is_mixed, needs_clarification=len(tokens) <= 2)

    if eng_score >= 2 or (eng_score >= 1 and len(tokens) >= 2 and pref in ("en", "hi", "hinglish")):
        return LanguageDetection("en", "roman", 0.82 if eng_score >= 2 else 0.65, "english")

    # Very short/ambiguous Latin input (e.g. "ok", "123", unknown spelling/dialect).
    return LanguageDetection(
        pref,
        "roman" if latin_count > 0 else "unknown",
        0.35,
        "preferred",
        needs_clarification=len(tokens) <= 2 and not re.search(r"\b(112|1078|108|101)\b", cleaned),
    )


# Normalize digits across all Indic & Arabic-Indic scripts to ASCII 0-9.
_DIGIT_MAP: dict[int, str] = {}
for _zero in (0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66, 0x0660, 0x06F0):
    for _i in range(10):
        _DIGIT_MAP[_zero + _i] = str(_i)


def normalize_digits(text: str) -> str:
    return text.translate(_DIGIT_MAP)


_GPS_RE = re.compile(r"(-?\d{1,2}\.\d{3,})\s*[, ]\s*(-?\d{1,3}\.\d{3,})")
_PEOPLE_NUM_RE = re.compile(
    r"(\d{1,4})\s*(?:people|persons?|members?|family|families|residents?|citizens?|elderly(?:\s+citizens?)?|"
    r"senior(?:\s+citizens?)?|adults?|children|kids?|babies|patients?|women|men|log|logon|loko|loka|lok|"
    r"manush|makkal|mandi|jana|aalkkar|loki|लोग|व्यक्ति|सदस्य|बुज़ुर्ग|बुजुर्ग|बच्चे|લોકો|માણસ|लोक|জনে|মানুষ|"
    r"மக்கள்|నరులు|మంది|ಜನ|ആളുകൾ|ਲੋਕ|لوگ)",
    re.I,
)
_WORD_NUMBERS: dict[str, int] = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "ek": 1, "do": 2, "teen": 3, "char": 4, "paanch": 5, "panch": 5, "chhe": 6, "saat": 7, "aath": 8, "das": 10,
    "be": 2, "tran": 3, "don": 2,
    "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, "छह": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10,
    "બે": 2, "ત્રણ": 3, "ચાર": 4, "પાંચ": 5, "छः": 6, "दोन": 2, "दहा": 10,
}
_VALID_CATEGORIES = frozenset({
    "PEOPLE_TRAPPED",
    "MEDICAL_EMERGENCY",
    "EVACUATION_NEEDED",
    "RESIDENTIAL_FLOODING",
    "SUPPLY_SHORTAGE",
    "INFRASTRUCTURE_DAMAGE",
    "WATERLOGGING",
    "OTHER",
})


def extract_gps(text: str) -> tuple[float | None, float | None]:
    """Extract GPS coordinates verbatim when within valid India/world bounds."""
    norm = normalize_digits(text)
    m = _GPS_RE.search(norm)
    if not m:
        return None, None
    lat, lng = float(m.group(1)), float(m.group(2))
    if -90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0:
        return lat, lng
    return None, None


_VALID_URGENCY = frozenset({"CRITICAL", "HIGH", "MEDIUM", "LOW"})

_RESOURCE_PATTERNS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("boat", ("boat", "inflatable", "nav", "naav", "नाव", "નૌકા", "बोट", "বোট", "படகு", "పడవ", "ದೋಣಿ", "ബോട്ട്", "کشتی")),
    ("ambulance", ("ambulance", "एम्बुलेंस", "એમ્બ્યુલન્સ", "অ্যাম্বুলেন্স", "ஆம்புலன்ஸ்", "ఆంబులెన్స్", "ಆಂಬ್ಯುಲೆನ್ಸ್", "ആംബുലൻസ്", "ایمبولینس")),
    ("medical kit", ("medical", "medicine", "doctor", "injur", "hurt", "bleed", "दवा", "डॉक्टर", "घायल", "દવા", "ઈજા", "મருத்துவ", "மருத்துவ", "మందు", "ಔಷಧ")),
    ("life jackets", ("life jacket", "jacket", "deep water", "drown", "डूब", "ડૂબ", "लाइफ जैकेट")),
    ("drinking water", ("drinking water", "water shortage", "thirst", "पीने का पानी", "પીવાનું પાણી", "পানীয় জল", "குடிநீர்", "తాగునీరు")),
    ("food supplies", ("food", "ration", "hungry", "khana", "खाना", "રાશન", "ભોજન", "अन्न", "খাবার", "உணவு", "ఆహారం", "ಆಹಾರ", "ഭക്ഷണം", "کھانا")),
    ("evacuation vehicle", ("evacuat", "bus", "truck", "rescue vehicle", "निकाल", "બહાર કાઢ", "बाहेर काढा")),
)


def extract_emergency_fields(text: str) -> dict[str, Any]:
    """Standardized, language-agnostic offline extraction preserving exact numbers & GPS."""
    norm = normalize_digits(text or "")
    lower = norm.lower()

    def has(*words: str) -> bool:
        return any(w in lower for w in words)

    people: int | None = None
    m = _PEOPLE_NUM_RE.search(norm)
    if m:
        val = int(m.group(1))
        if 0 < val <= 10000:
            people = val
    else:
        for word, num in _WORD_NUMBERS.items():
            if re.search(rf"(^|\s){re.escape(word)}\s+(people|person|log|loko|loka|manush|makkal|mandi|jana|लोग|व्यक्ति|લોકો|लोक|মানুষ)", lower):
                people = num
                break

    trapped_flag = has(
        "trapped", "stuck", "stranded", "roof", "rooftop",
        "fanse", "fase", "phanse", "phans", "chhat", "chat", "dhaba", "atke", "adaklo", "maatikittom", "chikkukuni", "kudungi", "fasaaya",
        "फंस", "फँस", "छत", "फसायेला", "ફસાય", "છાપરા", "અગાસી", "अडकलो", "गच्ची", "আটকে", "ছাদ", "மாட்டி", "மொட்டை", "చిక్కు", "దాబా", "ಸಿಲುಕ", "കുടുങ്ങി", "ਫਸ", "پھنس",
    )
    injuries: bool | None = (
        False
        if has("no one injured", "nobody injured", "not injured", "no injuries", "no injury", "koi ghayal nahi", "कोई घायल नहीं", "કોઈ ઘાયલ નથી")
        else True
        if has("injur", "bleeding", "hurt", "ghayal", "jakhmi", "zakmi", "kaayam", "gaayam", "gaya", "parikku", "घायल", "चोट", "જખમી", "ઈજા", "जखमी", "আহত", "காயம்", "గాయం", "ಗಾಯ", "പരിക്ക്", "ਜ਼ਖਮੀ", "زخمی")
        else None
    )
    medical = True if has("medical", "doctor", "ambulance", "hospital", "medicine", "pregnant", "डॉक्टर", "बीमार", "दवा", "गर्भवती", "એમ્બ્યુલન્સ", "દવા", "डॉक्टर", "অ্যাম্বুলেন্স", "மருத்துவ", "ఆంబులెన్స్", "ಆಂಬ್ಯುಲೆನ್ಸ್", "ആംബുലൻസ്", "ایمبولینس") else None

    vulnerable: list[str] = []
    if has("elderly", "old", "senior", "buzurg", "bujurg", "vriddh", "बुज़ुर्ग", "बुजुर्ग", "વૃદ્ધ", "ज्येष्ठ", "বয়স্ক", "முதியோர்", "వృద్ధులు", "ವೃದ್ಧರು", "വയോജന", "ਬਜ਼ੁਰਗ", "بزرگ"):
        vulnerable.append("elderly")
    if has("pregnant", "garbhvati", "गर्भवती", "સગર્ભા", "গর্ভবতী", "கர்ப்பிணி", "గర్భిణి", "ಗರ್ಭಿಣಿ", "ഗർഭിണി", "ਗਰਭਵਤੀ", "حاملہ"):
        vulnerable.append("pregnant woman")
    if has("child", "children", "baby", "infant", "bachch", "bacch", "bacche", "shishu", "बच्च", "शिशु", "બાળક", "मुले", "শিশু", "குழந்தை", "పిల్లలు", "ಮಕ್ಕಳು", "കുട്ടികൾ", "ਬੱਚੇ", "بچے"):
        vulnerable.append("children")
    if has("disab", "wheelchair", "divyang", "दिव्यांग", "દિવ્યાંગ", "প্রতিবন্ধী", "மாற்றுத்திறனாளி", "దివ్యాంగులు", "ದಿವ್ಯಾಂಗ", "ഭിന്നശേഷി", "معذور"):
        vulnerable.append("person with disability")

    if trapped_flag:
        category = "PEOPLE_TRAPPED"
    elif medical:
        category = "MEDICAL_EMERGENCY"
    elif has("evacuat", "nikal", "nikalo", "निकाल", "બહાર કાઢ", "बाहेर काढा", "সরাতে", "வெளியேற்ற", "తరలించ"):
        category = "EVACUATION_NEEDED"
    elif has("food", "drinking water", "water shortage", "khana", "ration", "खाना", "पीने", "ભોજન", "પીવાનું", "अन्न", "খাবার", "உணவு", "ఆహారం", "ಆಹಾರ", "ഭക്ഷണം", "کھانا"):
        category = "SUPPLY_SHORTAGE"
    elif has("wire", "pole", "bridge", "collapsed", "bijli", "electric", "current", "बिजली", "વીજળી", "वीज", "বিদ্যুৎ", "மின்சாரம்", "విద్యుత్", "ವಿದ್ಯುತ್", "വൈദ്യുതി", "بجلی"):
        category = "INFRASTRUCTURE_DAMAGE"
    elif has("house", "home", "ghar", "gharma", "gharat", "bari", "barite", "veetil", "veettil", "intlo", "mane", "maneli", "paani", "pani", "flood", "baadh", "pur", "poor", "bonna", "vellam", "varada", "pravaha", "harh", "sailab", "घर", "पानी भर", "બાળ", "પૂર", "પાણી", "घरात", "पाणी", "বন্যা", "জল", "வெள்ளம்", "వరద", "ಪ್ರವಾಹ", "വെള്ളം", "ਹੜ੍ਹ", "سیلاب"):
        category = "RESIDENTIAL_FLOODING"
    elif has("waterlog", "water logging", "road flood", "street flood"):
        category = "WATERLOGGING"
    else:
        category = "OTHER"

    lat, lng = extract_gps(norm)
    required_resources = [res for res, pats in _RESOURCE_PATTERNS if has(*pats)]
    if trapped_flag and "boat" not in required_resources:
        required_resources.append("boat")
    if medical and "medical kit" not in required_resources:
        required_resources.append("medical kit")

    urgency_indicators: list[str] = []
    if trapped_flag:
        urgency_indicators.append("people trapped")
    if injuries:
        urgency_indicators.append("injuries reported")
    if medical:
        urgency_indicators.append("medical assistance requested")
    if vulnerable:
        urgency_indicators.append("vulnerable individuals present")
    if has("urgent", "immediately", "asap", "turant", "jaldi", "foran", "तुरंत", "તાત્કાલિક", "तातडीने", "জরুরি", "உடனே", "తక్షణ", "ತುರ್ತು", "അടിയന്തരം", "فوری", "rising fast", "danger"):
        urgency_indicators.append("immediate danger / rising water")

    if (trapped_flag and (injuries or medical or vulnerable or (people is not None and people >= 4))) or (
        injuries and medical
    ):
        urgency_level: str | None = "CRITICAL"
    elif trapped_flag or injuries or medical or category == "EVACUATION_NEEDED" or (vulnerable and category == "RESIDENTIAL_FLOODING"):
        urgency_level = "HIGH"
    elif category in ("RESIDENTIAL_FLOODING", "SUPPLY_SHORTAGE", "INFRASTRUCTURE_DAMAGE"):
        urgency_level = "MEDIUM"
    elif category == "WATERLOGGING":
        urgency_level = "LOW"
    else:
        urgency_level = None

    missing: list[str] = []
    if people is None:
        missing.append("number of people")
    if injuries is None:
        missing.append("injuries")
    if lat is None or lng is None:
        missing.append("exact location")

    return {
        "category": category if category in _VALID_CATEGORIES else "OTHER",
        "people_affected": people,
        "people_trapped": people if trapped_flag else None,
        "injuries_reported": injuries,
        "medical_assistance_required": medical,
        "vulnerable_groups": vulnerable,
        "urgency_level": urgency_level,
        "urgency_indicators": urgency_indicators,
        "required_resources": required_resources,
        "location_hint": None,
        "latitude": lat,
        "longitude": lng,
        "missing_information": missing,
    }


def sanitize_extracted(raw: dict[str, Any] | None, source_text: str) -> dict[str, Any]:
    """Merge & validate LLM-extracted fields against deterministic baseline, preserving GPS verbatim."""
    base = extract_emergency_fields(source_text)
    if not isinstance(raw, dict):
        return base

    out = dict(base)
    cat = raw.get("category")
    if isinstance(cat, str) and cat.upper() in _VALID_CATEGORIES:
        out["category"] = cat.upper()

    for key in ("people_affected", "people_trapped"):
        val = raw.get(key)
        if isinstance(val, int) and not isinstance(val, bool) and 0 <= val <= 10000:
            out[key] = val

    for key in ("injuries_reported", "medical_assistance_required"):
        val = raw.get(key)
        if isinstance(val, bool):
            out[key] = val

    vg = raw.get("vulnerable_groups")
    if isinstance(vg, list):
        cleaned = [str(x).strip()[:60] for x in vg if str(x).strip()]
        if cleaned:
            out["vulnerable_groups"] = list(dict.fromkeys([*out["vulnerable_groups"], *cleaned]))

    urg = raw.get("urgency_level")
    if isinstance(urg, str) and urg.upper() in _VALID_URGENCY:
        # Never downgrade a higher deterministic urgency assessment.
        rank = {"CRITICAL": 4, "HIGH": 3, "MEDIUM": 2, "LOW": 1}
        if out["urgency_level"] is None or rank[urg.upper()] >= rank[out["urgency_level"]]:
            out["urgency_level"] = urg.upper()

    for list_key in ("urgency_indicators", "required_resources"):
        vals = raw.get(list_key)
        if isinstance(vals, list):
            cleaned_list = [str(x).strip()[:60] for x in vals if str(x).strip()]
            if cleaned_list:
                out[list_key] = list(dict.fromkeys([*out[list_key], *cleaned_list]))[:8]

    loc = raw.get("location_hint")
    if isinstance(loc, str) and loc.strip():
        out["location_hint"] = loc.strip()[:200]

    # Always prefer verbatim regex-extracted GPS coordinates from user text over LLM paraphrase.
    if base["latitude"] is not None and base["longitude"] is not None:
        out["latitude"] = base["latitude"]
        out["longitude"] = base["longitude"]
    else:
        lat, lng = raw.get("latitude"), raw.get("longitude")
        if (
            isinstance(lat, (int, float))
            and isinstance(lng, (int, float))
            and -90.0 <= float(lat) <= 90.0
            and -180.0 <= float(lng) <= 180.0
        ):
            out["latitude"] = float(lat)
            out["longitude"] = float(lng)

    missing = list(raw.get("missing_information")) if isinstance(raw.get("missing_information"), list) else []
    computed_missing: list[str] = []
    if out["people_affected"] is None:
        computed_missing.append("number of people")
    if out["injuries_reported"] is None:
        computed_missing.append("injuries")
    if out["latitude"] is None and not out["location_hint"]:
        computed_missing.append("exact location")
    out["missing_information"] = list(dict.fromkeys([*(str(x) for x in missing if str(x).strip()), *computed_missing]))
    return out
