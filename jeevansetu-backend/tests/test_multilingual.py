"""Offline multilingual verification covering all 22 scheduled languages + English + Hinglish + 38-language parity."""

import re
from pathlib import Path
from typing import Any

import httpx
import pytest

from app.core.config import settings
from app.seed import DEMO_PASSWORD
from app.services import assistant as assistant_service
from app.services.languages import (
    LANGUAGES,
    SUPPORTED_LANGUAGE_CODES,
    detect_language,
    extract_emergency_fields,
    extract_gps,
    sanitize_extracted,
)
from tests.conftest import login


class _MockGeminiResp:
    def __init__(self, payload: dict[str, Any]) -> None:
        self.status_code = 200
        self._payload = payload
        self.request = httpx.Request("POST", "https://example.invalid")

    def raise_for_status(self) -> None:
        return None

    def json(self) -> dict[str, Any]:
        return self._payload


def test_backend_matches_all_38_frontend_languages() -> None:
    ts_path = Path(__file__).resolve().parents[2] / "frontend" / "src" / "i18n" / "languages.ts"
    ts_text = ts_path.read_text(encoding="utf-8")
    fe_codes = set(re.findall(r'code:\s*"([^"]+)"', ts_text))
    be_codes = {spec.code for spec in LANGUAGES}
    assert len(fe_codes) == 38
    assert len(be_codes) == 38
    assert fe_codes == be_codes
    assert sum(1 for s in LANGUAGES if s.scheduled) == 22


def test_languages_endpoint_lists_all_38(client) -> None:
    r = client.get("/api/v1/assistant/languages")
    assert r.status_code == 200
    items = r.json()
    assert len(items) == 38
    assert {i["code"] for i in items} == SUPPORTED_LANGUAGE_CODES


# All 22 scheduled Indian languages + English + Hinglish (native scripts).
NATIVE_CASES: list[tuple[str, str, str]] = [
    ("en", "Six people are trapped on the roof near 22.3012, 73.1715. Help!", "en"),
    ("hi", "मेरे घर में पानी भर गया है, छत पर 6 लोग फंसे हैं। मदद चाहिए!", "hi"),
    ("hinglish", "Mere ghar me paani bhar gaya hai, 4 log chhat pe fanse hai maddad karo", "hinglish"),
    ("as", "মোৰ ঘৰত বানপানী সোমাইছে, আমি আছোঁ আৰু সহায় লাগিব", "as"),
    ("bn", "আমার বাড়িতে বন্যার জল ঢুকেছে, ৫ জন মানুষ আটকে আছেন, সাহায্য করুন", "bn"),
    ("brx", "आंनि नआव दै हाबदों, हेफाजाब नांगौ", "brx"),
    ("doi", "साढ़े घर च पाणी बरी गेया ऐ, मदद चाहिदी ऐ", "doi"),
    ("gu", "મારા ઘરમાં પૂરનું પાણી ભરાઈ ગયું છે, ૫ લોકો છત પર ફસાયા છે, મદદ કરો", "gu"),
    ("kn", "ನನ್ನ ಮನೆಯಲ್ಲಿ ಪ್ರವಾಹದ ನೀರು ತುಂಬಿದೆ, ಸಹಾಯ ಬೇಕು", "kn"),
    ("ks", "میٲنِس گَرَس منٛز آو آب، مَدَتھ کٔرِو", "ks"),
    ("kok", "म्हज्या घरांत उदक भरलां, मजत जाय", "kok"),
    ("mai", "हमर घर मे बाढ़िक पानि भरि गेल अछि, मदति करू", "mai"),
    ("ml", "എന്റെ വീട്ടിൽ വെള്ളം കയറി, സഹായം വേണം", "ml"),
    ("mni", "ꯑꯩꯒꯤ ꯌꯨꯝꯗꯥ ꯏꯁꯤꯡ ꯆꯪꯂꯦ", "mni"),
    ("mr", "माझ्या घरात पुराचे पाणी शिरले आहे, आम्हाला मदत करा", "mr"),
    ("ne", "मेरो घरमा बाढी पसेको छ, मलाई सहयोग गर्नुहोस्", "ne"),
    ("or", "ମୋ ଘରେ ବନ୍ୟା ପାଣି ପଶିଛି, ସାହାଯ୍ୟ କରନ୍ତୁ", "or"),
    ("pa", "ਮੇਰੇ ਘਰ ਵਿੱਚ ਹੜ੍ਹ ਦਾ ਪਾਣੀ ਭਰ ਗਿਆ ਹੈ, ਮਦਦ ਕਰੋ", "pa"),
    ("sa", "मम गृहे जलप्लावनम् अस्ति, कृपया सहायताम् कुरु", "sa"),
    ("sat", "ᱚᱲᱟᱜ ᱨᱮ ᱫᱟᱜ ᱵᱚᱞᱚ ᱟᱠᱟᱱᱟ", "sat"),
    ("sd", "منهنجي گهر ۾ ٻوڏ جو پاڻي گهري ويو آهي، مدد ڪريو", "sd"),
    ("ta", "எங்கள் வீட்டில் வெள்ளம் புகுந்துள்ளது, உடனே உதவி தேவை", "ta"),
    ("te", "మా ఇంట్లో వరద నీరు వచ్చింది, తక్షణ సహాయం కావాలి", "te"),
    ("ur", "میرے گھر میں سیلاب کا پانی داخل ہو گیا ہے، مدد چاہیے", "ur"),
]


@pytest.mark.parametrize("preferred,message,expected", NATIVE_CASES)
def test_detect_language_all_22_scheduled_plus_en_hinglish(
    preferred: str, message: str, expected: str
) -> None:
    det = detect_language(message, preferred_lang=preferred)
    assert det.code == expected, f"Expected {expected}, got {det} for {message!r}"


ROMAN_AND_MIXED_CASES: list[tuple[str, str, str, bool]] = [
    ("en", "maru gharma pani bharyu che, 4 loko dhaba uppar che, madad", "gu", False),
    ("en", "majhya gharat purache paani shirale aahe, vachva", "mr", False),
    ("en", "amar barite bonna hoyeche, jol dhuke geche, bachao", "bn", False),
    ("en", "engal veetil vellam irukku, udavi venum", "ta", False),
    ("en", "maa intlo varada neellu unnamu, sahayam kavali", "te", False),
    ("en", "nanna maneli neeru pravaha ide, sahaya beku", "kn", False),
    ("en", "ente veettil vellam undu, sahayam venam", "ml", False),
    ("en", "mere ghar me panni bhr gya h, bchao plz maddad chaiye", "hinglish", False),
    ("en", "मेरे घर में flood water आ गया है, please call 112 help", "hi", True),
    ("gu", "મારા ઘરમાં waterlogging છે, need help urgently", "gu", True),
]


@pytest.mark.parametrize("preferred,message,expected,expect_mixed", ROMAN_AND_MIXED_CASES)
def test_detect_roman_typos_and_mixed_languages(
    preferred: str, message: str, expected: str, expect_mixed: bool
) -> None:
    det = detect_language(message, preferred_lang=preferred)
    assert det.code == expected, f"Expected {expected}, got {det} for {message!r}"
    if expect_mixed:
        assert det.is_mixed is True


def test_uncertain_input_requests_clarification() -> None:
    for sample in ("", "???", "ok", "12345"):
        det = detect_language(sample, preferred_lang="gu")
        assert det.code == "gu"
        assert det.needs_clarification is True


def test_indic_digits_gps_and_extraction_standardized() -> None:
    gu_msg = "મારા ઘરમાં પૂરનું પાણી ભરાયું છે, ૫ લોકો છત પર ફસાયા છે, GPS 22.3012, 73.1715"
    ext = extract_emergency_fields(gu_msg)
    assert ext["category"] == "PEOPLE_TRAPPED"
    assert ext["people_affected"] == 5
    assert ext["people_trapped"] == 5
    assert ext["latitude"] == 22.3012
    assert ext["longitude"] == 73.1715

    # Even if LLM attempts to alter GPS coordinates, sanitize_extracted preserves user verbatim GPS.
    merged = sanitize_extracted(
        {
            "category": "PEOPLE_TRAPPED",
            "people_affected": 5,
            "latitude": 19.0000,
            "longitude": 72.0000,
            "location_hint": "Akota rooftop",
        },
        gu_msg,
    )
    assert merged["latitude"] == 22.3012
    assert merged["longitude"] == 73.1715
    assert merged["location_hint"] == "Akota rooftop"
    assert extract_gps("No coords here") == (None, None)


def test_gemini_single_call_json_and_non_json_fallback(
    client, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "GEMINI_ENABLED", True)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "fake-key-for-test")
    monkeypatch.setattr(settings, "GEMINI_MODEL", "gemini-3.5-flash-lite")

    json_reply = (
        '```json\n'
        '{"reply":"Dhaba uppar thi niche na utro, 112 par call karo.",'
        '"detected_language":"gu","detected_script":"roman","needs_clarification":false,'
        '"intent":"trapped","extracted":{"category":"PEOPLE_TRAPPED","people_affected":4,'
        '"people_trapped":4,"injuries_reported":true,"medical_assistance_required":null,'
        '"vulnerable_groups":["elderly"],"location_hint":"Alkapuri","latitude":null,"longitude":null,'
        '"missing_information":[]}}\n```'
    )

    class _FakeClient:
        def __init__(self, timeout: float) -> None:
            pass

        async def __aenter__(self) -> "_FakeClient":
            return self

        async def __aexit__(self, *args: Any) -> None:
            return None

        async def post(self, *args: Any, **kwargs: Any) -> _MockGeminiResp:
            return _MockGeminiResp({"candidates": [{"content": {"parts": [{"text": json_reply}]}}]})

    monkeypatch.setattr(assistant_service.httpx, "AsyncClient", _FakeClient)
    r = client.post(
        "/api/v1/assistant/chat",
        json={"message": "maru gharma pani che, 4 loko dhaba uppar fasaya, 22.3072, 73.1812", "language": "en"},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["is_demo"] is False
    assert body["detected_language"] == "gu"
    assert body["detected_script"] == "roman"
    assert body["suggested_action"] == "prepare_report"
    assert body["extracted"]["category"] == "PEOPLE_TRAPPED"
    assert body["extracted"]["people_trapped"] == 4
    assert body["extracted"]["latitude"] == 22.3072
    assert body["extracted"]["longitude"] == 73.1812
    assert "112" in body["reply"]

    # Plain non-JSON reply still returns safely without crashing
    class _PlainClient(_FakeClient):
        async def post(self, *args: Any, **kwargs: Any) -> _MockGeminiResp:
            return _MockGeminiResp({"candidates": [{"content": {"parts": [{"text": "Call 112 immediately."}]}}]})

    monkeypatch.setattr(assistant_service.httpx, "AsyncClient", _PlainClient)
    r2 = client.post("/api/v1/assistant/chat", json={"message": "Help needed", "language": "en"})
    assert r2.status_code == 200
    assert r2.json()["reply"] == "Call 112 immediately."
    assert r2.json()["is_demo"] is False

    # Truncated JSON never leaks raw braces into the chat UI
    class _TruncatedClient(_FakeClient):
        async def post(self, *args: Any, **kwargs: Any) -> _MockGeminiResp:
            return _MockGeminiResp({"candidates": [{"content": {"parts": [{"text": '{\n  "reply": "Call 112 and move upstairs."'}]}}]})

    monkeypatch.setattr(assistant_service.httpx, "AsyncClient", _TruncatedClient)
    r3 = client.post("/api/v1/assistant/chat", json={"message": "Help needed", "language": "en"})
    assert r3.status_code == 200
    assert r3.json()["reply"] == "Call 112 and move upstairs."
    assert "{" not in r3.json()["reply"]


def test_user_language_preference_and_multilingual_incident_accepted(client) -> None:
    citizen = login(client, "citizen.demo@example.com", DEMO_PASSWORD)
    for code in ("gu", "hinglish", "bn", "mr", "sat"):
        upd = client.patch("/api/v1/users/me", json={"preferred_language": code}, headers=citizen)
        assert upd.status_code == 200, f"Failed for {code}: {upd.text}"
        assert upd.json()["preferred_language"] == code

    inc = client.post(
        "/api/v1/incidents",
        json={
            "title": "Gujarat flood emergency",
            "description": "મારા ઘરમાં પૂરનું પાણી ભરાઈ ગયું છે, મદદ કરો.",
            "language": "gu",
            "category": "RESIDENTIAL_FLOODING",
            "latitude": 22.3012,
            "longitude": 73.1715,
        },
        headers={**citizen, "Idempotency-Key": "ml-gu-001"},
    )
    assert inc.status_code == 201, inc.text
    assert inc.json()["original_language"] == "gu"


def test_offline_demo_fallback_labels_unsupported_language(client) -> None:
    r = client.post(
        "/api/v1/assistant/chat",
        json={"message": "મારા ઘરમાં પૂરનું પાણી છે, મદદ કરો", "language": "gu"},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["is_demo"] is True
    assert body["language_support"] == "fallback"
    assert body["detected_language"] == "gu"
    assert "Fallback response" in body["reply"]

