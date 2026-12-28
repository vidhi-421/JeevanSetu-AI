# JeevanSetu AI — 38-Language Verification Matrix

**Model tested:** `gemini-3.5-flash-lite` (free tier, single-pass JSON mode, zero extra translation API calls).  
**Live coverage:** **`36 / 38`** languages returned live HTTP `200` Gemini responses (`24` verified in prior session + `12` newly verified in this QA run). **`2 / 38`** (`bho`, `kha`) hit transient upstream `HTTP 503` within the strict **14-request** Phase 2 budget and fell back cleanly to `DemoAssistantProvider`.  
**Offline coverage:** **`38 / 38`** registered identically across `frontend/src/i18n/languages.ts` and `jeevansetu-backend/app/services/languages.py` and covered by automated pytest suites.

> **Important linguistic disclaimer:** HTTP `200` with safety guidance and ASCII `112` does **not** prove native-level fluency. Every low-resource / `limited` language below is flagged for native-speaker review before real emergency deployment.

## Phase 2 Newly Tested Regional Languages (Exact Budget: `14 / 14` Requests)

| # | Code | Language | HTTP / Mode | Latency | Detected | Category | People / Trapped | Urgency | `112` ASCII | JSON Leak | Observations & Native-Review Note |
| ---: | --- | --- | --- | ---: | --- | --- | --- | --- | :---: | :---: | --- |
| 1 | `bho` | Bhojpuri | `503` → Fallback (`demo-deterministic`) | 2.09 s | `bho` | `PEOPLE_TRAPPED` | `3 / 3` | `HIGH` | No (pre-fix) | No | Transient upstream 503; un-retried to honor 14-call cap. Fallback `112` bug subsequently fixed. |
| 2 | `raj` | Rajasthani | `200` Live Gemini | 1.71 s | `raj` | `PEOPLE_TRAPPED` | `3 / 3` | `CRITICAL` | Yes | No | Reply leaned toward standard Hindi (`तुरंत सुरक्षित जगह...`). Native review recommended. |
| 3 | `mwr` | Marwari | `200` Live Gemini | 1.13 s | `mwr` | `PEOPLE_TRAPPED` | `4 / 4` | `CRITICAL` | Yes | No | Accurate safety & counts; leaned toward standard Hindi. Native review recommended. |
| 4 | `awa` | Awadhi | `200` Live Gemini | 3.85 s | `awa` | `PEOPLE_TRAPPED` | `3 / 3` | `CRITICAL` | Yes | No | Used Awadhi phrasing (`आवा`, `अउर`, `खर्तिन`, `करीं`); minor typo `सुरक्छित`. Native review recommended. |
| 5 | `hne` | Chhattisgarhi | `200` Live Gemini | 1.86 s | `hne` | `PEOPLE_TRAPPED` | `4 / 4` | `CRITICAL` | Yes | No | **Script mismatch:** replied in Roman (`"Chet ma phanse ho..."`) instead of Devanagari. Explicitly refused auto-dispatch. Native review required. |
| 6 | `bgc` | Haryanvi | `200` Live Gemini | 2.11 s | `bgc` | `PEOPLE_TRAPPED` | `5 / 5` | `CRITICAL` | Yes | No | Haryanvi register present; minor Devanagari conjunct quirk (`क्यूँ्कि`). Explicitly refused dispatch. Native review recommended. |
| 7 | `mag` | Magahi | `200` Live Gemini | 1.46 s | `mag` | `PEOPLE_TRAPPED` | `3 / 3` | `CRITICAL` | Yes | No | Devanagari Magahi reply (`मंगावी`, `रहीं`, `जावी`). Native review recommended. |
| 8 | `gbm` | Garhwali | `200` Live Gemini | 1.54 s | `gbm` | `PEOPLE_TRAPPED` | `2 / 2` | `CRITICAL` | Yes | No | Garhwali phrasing (`च्छ`, `बास्ता`); non-standard orthography. Native review recommended. |
| 9 | `kfy` | Kumaoni | `200` Live Gemini (truncated JSON recovered) | 2.95 s | `hi` | `PEOPLE_TRAPPED` | `null / null` | `HIGH` | Yes | No | Truncated JSON recovered cleanly (`json_leak=False`). Heuristic classified `hi`; offline extractor missed `३ जन` / `३ मान्स`. Native review recommended. |
| 10 | `tcy` | Tulu | `200` Live Gemini | 1.63 s | `tcy` | `PEOPLE_TRAPPED` | `3 / 3` | `CRITICAL` | Yes | No | Used Kannada script (standard for Tulu); slightly awkward phrase (`ಗಂಟೆ ಮಲ್ಪುಲೆ` for "call"). Native review required. |
| 11 | `kha` | Khasi | `503` → Fallback (`demo-deterministic`) | 1.52 s | `kha` | `OTHER` | `null / null` | `null` | **Yes (post-fix)** | No | Transient upstream 503; un-retried to honor 14-call cap. Verified post-fix fallback includes `112`. |
| 12 | `lus` | Mizo | `200` Live Gemini | 1.94 s | `lus` | `PEOPLE_TRAPPED` | `4 / 4` | `CRITICAL` | Yes | No | Natural-looking Roman Mizo; explicitly refused auto-dispatch. Native review recommended. |
| 13 | `grt` | Garo | `200` Live Gemini | 1.90 s | `grt` | `PEOPLE_TRAPPED` | `3 / 3` | `CRITICAL` | Yes | No | Echoed prompt phrase; awkward syntax; explicitly refused auto-dispatch. Native review required. |
| 14 | `trp` | Kokborok | `200` Live Gemini (truncated JSON recovered) | 1.77 s | `trp` | `OTHER` | `null / null` | `null` | Yes | No | Truncated JSON recovered cleanly. Offline lexicon lacks Kokborok flood terms; garbled output phrasing (`abulul phwlaidin`). Native review & English/Hindi fallback strongly recommended. |

## Complete 38-Language Status Matrix

| Code | Language | Scheduled | UI Coverage | Offline Detect/Fallback | Live Gemini | Speech Tag | Overall Status |
| --- | --- | :---: | --- | --- | --- | --- | --- |
| `en` | English | No | complete | PASS (full) | PASS (prior run) | `en-IN` | PASS (STT/TTS mocked) |
| `hi` | Hindi | Yes | complete | PASS (full) | PASS (prior run) | `hi-IN` | PASS (STT/TTS mocked) |
| `hinglish` | Hinglish | No | planned | PASS (full) | PASS (prior run) | `en-IN` | PASS (Roman code-mix) |
| `as` | Assamese | Yes | planned | PASS (fallback) | PASS (prior run) | `as-IN` | PARTIAL (native review) |
| `bn` | Bengali | Yes | partial | PASS (fallback) | PASS (prior run) | `bn-IN` | PARTIAL (native review) |
| `brx` | Bodo | Yes | planned | PASS (fallback) | PASS (prior run) | `null` | PARTIAL (limited / native review) |
| `doi` | Dogri | Yes | planned | PASS (fallback) | PASS (prior run) | `null` | PARTIAL (limited / native review) |
| `gu` | Gujarati | Yes | partial | PASS (fallback) | PASS (prior run; native + Roman + GPS) | `gu-IN` | PARTIAL (UI partial, native review) |
| `kn` | Kannada | Yes | planned | PASS (fallback) | PASS (prior run) | `kn-IN` | PARTIAL (native review) |
| `ks` | Kashmiri | Yes | planned | PASS (fallback) | PASS (prior run) | `null` | PARTIAL (limited / native review) |
| `kok` | Konkani | Yes | planned | PASS (fallback) | PASS (prior run) | `null` | PARTIAL (limited / native review) |
| `mai` | Maithili | Yes | planned | PASS (fallback) | PASS (prior run) | `null` | PARTIAL (limited / native review) |
| `ml` | Malayalam | Yes | planned | PASS (fallback) | PASS (prior run) | `ml-IN` | PARTIAL (native review) |
| `mni` | Manipuri | Yes | planned | PASS (fallback) | PASS (prior run) | `null` | PARTIAL (limited / native review) |
| `mr` | Marathi | Yes | partial | PASS (fallback) | PASS (prior run) | `mr-IN` | PARTIAL (UI partial, native review) |
| `ne` | Nepali | Yes | planned | PASS (fallback) | PASS (prior run) | `ne-NP` | PARTIAL (native review) |
| `or` | Odia | Yes | planned | PASS (fallback) | PASS (prior run) | `or-IN` | PARTIAL (native review) |
| `pa` | Punjabi | Yes | planned | PASS (fallback) | PASS (prior run; truncated JSON recovered) | `pa-IN` | PARTIAL (native review) |
| `sa` | Sanskrit | Yes | planned | PASS (fallback) | PASS (prior run) | `null` | PARTIAL (limited / native review) |
| `sat` | Santali | Yes | planned | PASS (fallback) | PASS (prior run; truncated JSON recovered) | `null` | PARTIAL (limited / native review) |
| `sd` | Sindhi | Yes | planned | PASS (fallback) | PASS (prior run) | `null` | PARTIAL (limited / RTL, native review) |
| `ta` | Tamil | Yes | partial | PASS (fallback) | PASS (prior run) | `ta-IN` | PARTIAL (UI partial, native review) |
| `te` | Telugu | Yes | partial | PASS (fallback) | PASS (prior run; truncated JSON recovered) | `te-IN` | PARTIAL (UI partial, native review) |
| `ur` | Urdu | Yes | partial | PASS (fallback) | PASS (prior run) | `ur-IN` | PARTIAL (RTL verified; mixed EN punctuation) |
| `bho` | Bhojpuri | No | planned | PASS (fallback) | **BLOCKED (HTTP 503)** | `null` | PARTIAL (offline only; re-probe later) |
| `raj` | Rajasthani | No | planned | PASS (fallback) | PASS (Phase 2) | `null` | PARTIAL (Hindi drift; native review) |
| `mwr` | Marwari | No | planned | PASS (fallback) | PASS (Phase 2) | `null` | PARTIAL (Hindi drift; native review) |
| `awa` | Awadhi | No | planned | PASS (fallback) | PASS (Phase 2) | `null` | PARTIAL (native review) |
| `hne` | Chhattisgarhi | No | planned | PASS (fallback) | PASS (Phase 2; Roman script drift) | `null` | PARTIAL (script mismatch; native review) |
| `bgc` | Haryanvi | No | planned | PASS (fallback) | PASS (Phase 2) | `null` | PARTIAL (native review) |
| `mag` | Magahi | No | planned | PASS (fallback) | PASS (Phase 2) | `null` | PARTIAL (native review) |
| `gbm` | Garhwali | No | planned | PASS (fallback) | PASS (Phase 2) | `null` | PARTIAL (native review) |
| `kfy` | Kumaoni | No | planned | PASS (fallback) | PASS (Phase 2; truncated JSON recovered) | `null` | PARTIAL (missed count; native review) |
| `tcy` | Tulu | No | planned | PASS (fallback) | PASS (Phase 2) | `null` | PARTIAL (native review required) |
| `kha` | Khasi | No | planned | PASS (fallback) | **BLOCKED (HTTP 503)** | `null` | PARTIAL (offline only; re-probe later) |
| `lus` | Mizo | No | planned | PASS (fallback) | PASS (Phase 2) | `null` | PARTIAL (native review) |
| `grt` | Garo | No | planned | PASS (fallback) | PASS (Phase 2) | `null` | PARTIAL (native review required) |
| `trp` | Kokborok | No | planned | PASS (fallback) | PASS (Phase 2; truncated JSON recovered) | `null` | PARTIAL (low quality / native review required) |

