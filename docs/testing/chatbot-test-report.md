# JeevanSetu AI — Multilingual Chatbot QA Test Report

**Date:** 2026-12-27  
**Repository:** `https://github.com/vidhi-421/JeevanSetu-AI` (`master`)  
**Scope:** End-to-end QA across backend API, multilingual extraction, real Chromium browser flows (Playwright), responsive viewports, mocked browser voice assistant, security/RBAC, database persistence/rollback, concurrent load, and PWA offline behavior.  
**Environment:** Local SQLite (`jeevansetu_dev.db` for dev; isolated temp SQLite DBs for pytest), read-only Supabase PostgreSQL verification, Vite production preview (`http://127.0.0.1:4173`), isolated Playwright Chromium (`1255`), `gemini-3.5-flash-lite` free tier (no billing enabled). Zero credentials or personal data are included.

---

## 1. Summary Table

| Category | Tests Executed | Passed | Failed | Partial / Blocked | Mode |
| --- | ---: | ---: | ---: | ---: | --- |
| Existing backend regression suite | 75 | 75 | 0 | 0 | Offline (mocked Gemini, temp SQLite) |
| Synthetic emergency evaluation dataset (`S01`–`S55` + count check) | 56 | 56 | 0 | 0 | Deterministic offline |
| Security, RBAC, DB rollback, DB-down, duplicate non-auto-merge | 7 | 7 | 0 | 0 | Offline (temp SQLite) |
| Concurrent load bursts (10 / 25 / 50 users) | 3 | 3 | 0 | 0 | Offline (mocked Gemini, 10 ms stub) |
| Live Gemini Phase 2 regional language probe | 14 | 12 | 0 | 2 (`bho`, `kha` HTTP 503 fallback) | Live Gemini (`14/14` budget cap) |
| Browser E2E — Desktop portals & chatbot flows (Phase 3) | 20 | 20 | 0 | 0 | Playwright Chromium (mocked `/chat` & POST `/incidents`) |
| Responsive, Urdu RTL & keyboard focus (Phase 4) | 8 | 8 | 0 | 0 | Playwright Chromium (6 viewports) |
| Voice assistant (Phase 5) | 4 | 4 | 0 | 0 | Playwright Chromium (mocked Web Speech / `getUserMedia`) |
| PWA offline, manifest, caches & encrypted IDB (Phase 10) | 8 | 7 | 0 | 1 (`regsCount=0` at 2.5 s; active by end of run) | Playwright Chromium (`vite preview`) |
| **Total automated / scripted checks** | **195** | **192** | **0** | **3** | Mixed (see column above) |

> **Honesty note:** No real microphone audio, audible speakers, real telephony calls, or live production emergency alerts were tested. All repeated browser tests and load tests used mocked Gemini responses to avoid unnecessary API credit usage. Two Phase 2 live probes (`bho`, `kha`) hit upstream Gemini `HTTP 503 Service Unavailable` and fell back cleanly.

---

## 2. Phase-by-Phase Results

### Phase 1 — System Verification & Build
| Check | Expected | Actual | Status |
| --- | --- | --- | --- |
| Git synchronization | Clean fetch of `origin/master` | 0 new remote commits; teammate code preserved | PASS |
| Backend health (`GET /api/v1/health`) | HTTP 200, SQLite healthy | `{"status":"ok","database":{"status":"healthy","dialect":"sqlite"},"demo_mode":true}` | PASS |
| Backend capabilities (`GET /api/v1/assistant/capabilities`) | Dynamic provider report | `llm.provider=gemini-3.5-flash-lite`, `connected=true`, `languages_total=38`, `telephony.connected=false` | PASS |
| Read-only Supabase PostgreSQL | Connect without mutating live DB | Connected to PostgreSQL 17.12; PostGIS `3.3.7` available (not enabled); `public` schema empty & untouched | PASS |
| Frontend typecheck & production build | Exit code `0`, SW generated | `tsc -b` exit `0`; `vite build` exit `0`; PWA v2.0.0 (`56` precache entries, `2009.93 KiB`) | PASS |
| Full backend `pytest -v` (post-fix) | All tests pass | **`141 passed, 1 warning in 27.99s`** (benign `StarletteDeprecationWarning`) | PASS |

### Phase 2 — Live Regional Language Testing (Max 14 Requests)
See full 38-language matrix in [language-verification.md](language-verification.md).
- **14/14** requests consumed (`bho`, `raj`, `mwr`, `awa`, `hne`, `bgc`, `mag`, `gbm`, `kfy`, `tcy`, `kha`, `lus`, `grt`, `trp`).
- **12/14** returned genuine live `gemini-3.5-flash-lite` replies (`0` JSON leaks, `12/12` ASCII `112`, `0` false dispatch confirmations).
- **2/14** (`bho`, `kha`) encountered upstream `HTTP 503` and cleanly served `DemoAssistantProvider` fallback.

### Phase 3 — Real Browser Testing (Playwright Chromium)
Screenshots stored under `docs/testing/screenshots/`:
- [phase3-citizen-floating-open.png](screenshots/phase3-citizen-floating-open.png)
- [phase3-citizen-assistant-hi.png](screenshots/phase3-citizen-assistant-hi.png)
- [phase3-report-review-dialog.png](screenshots/phase3-report-review-dialog.png)
- [phase3-admin-assistant.png](screenshots/phase3-admin-assistant.png)

| Test Case | Expected | Actual | Status |
| --- | --- | --- | --- |
| Public landing page load | Title & layout load | `JeevanSetu AI — Flood Intelligence & Rescue Coordination` | PASS |
| Citizen demo sign-in | Navigate to `/citizen` | `/citizen` loaded | PASS |
| Floating `ChatLauncher` open / close | Opens and restores trigger | Open & close verified | PASS |
| Empty input disables Send | Disabled when blank | Disabled | PASS |
| Send & receive mocked Gemini reply | 1 API call, reply rendered | `calls=1` | PASS |
| Loading indicator | Typing indicator visible | `visible=true` | PASS |
| Duplicate rapid submit prevented | Only 1 request sent | `calls=1` despite rapid Enter | PASS |
| XSS payload safety | Rendered as plain text, zero execution | `window.__xss` falsy; raw `<script>` visible as text | PASS |
| Emoji + Unicode + long token wrapping | Clean rendering without overflow | Rendered cleanly | PASS |
| History restoration across reload | Restored from `sessionStorage` | `Mocked Gemini reply #1` present post-reload | PASS |
| Network failure fallback | Honest demo fallback label | `demo fallback` badge shown | PASS |
| Language switch to Hindi + reply | Hindi UI + reply | Hindi navigation, button & `मॉक जवाब` verified | PASS |
| Report preview cancel prevents submit | Zero POST requests | `posts=0` | PASS |
| Submit disabled without confirmation | Disabled until checkbox ticked | Verified | PASS |
| Isolated mocked incident submit + `Idempotency-Key` | 1 POST with key header | `posts=1`, `idemp=true`, `lang=en` | PASS |
| New conversation resets thread | Previous messages cleared | Verified | PASS |
| Admin assistant & dynamic AI badge | Shows `Multilingual AI (gemini-3.5-flash-lite)` | Verified (post-fix) | PASS |
| Admin Calling Agent accessible | Teammate page preserved | Loaded without error | PASS |
| Rescue team assistant portal | Loads `/rescue/assistant` | Verified | PASS |

### Phase 4 — Mobile, Responsive, RTL & Accessibility
Screenshots: [phase4-assistant-360x800.png](screenshots/phase4-assistant-360x800.png), [phase4-urdu-rtl-390x844.png](screenshots/phase4-urdu-rtl-390x844.png).
- All 6 viewports (`360×800`, `390×844`, `412×915`, `768×1024`, `1366×768`, `1920×1080`): `overflow=false`, `overlap=false`, `inView=true` (both send & mic buttons accessible).
- Hindi, Gujarati, and Urdu scripts rendered cleanly in a single message thread.
- Urdu RTL check: `docDir="rtl"`, `inputDir="rtl"`. (Visual note: mixed English fallback labels inherit RTL punctuation reversal — logged in [remaining-limitations.md](remaining-limitations.md).)
- Keyboard focus indicator verified on `#chat-input-page`.

### Phase 5 — Voice Assistant (Mocked Speech Only)
Screenshot: [phase5-voice-assistant.png](screenshots/phase5-voice-assistant.png).
- Mocked `SpeechRecognition`, `speechSynthesis`, and `navigator.mediaDevices.getUserMedia`: `rec=1`, `tts=1`, transcript displayed (`PASS`).
- Voice and text share conversation history across routes (`PASS`).
- Microphone denial displays clear fallback message (`PASS`).
- Unsupported browser speech API displays clear fallback message (`PASS`).
- **Not tested:** Real hardware microphone audio capture, acoustic noise handling, and audible device TTS voices.

### Phase 6 — 55-Scenario Synthetic Emergency Evaluation (`test_evaluation_50.py`)
55 scenarios (`S01`–`S55`) across rooftop trapping, injured children, pregnant women, elderly citizens, persons with disabilities, missing family members, medical emergencies, food/water shortages, invalid GPS coordinates, missing locations, multi-family emergencies, Hindi-English & Gujarati-English mixing, typos, ambiguous inputs, non-emergency queries, and prompt-injection attempts.  
Result: **`56/56 passed`** (deterministic local extraction only — **not** claimed as live Gemini accuracy).

### Phase 7 — Security & Privacy (`test_security_and_db.py`)
- Missing/invalid/expired JWT → HTTP `401` (`PASS`).
- RBAC enforcement matrix across Citizen/Rescue/Admin for audit logs, analytics, duplicates, teams (`PASS`).
- Empty, >2000 char, invalid channel, out-of-range lat/lon, invalid language code → HTTP `422` (`PASS`).
- XSS/SQLi/emoji/Indic characters preserved verbatim without SQL injection or script execution (`PASS`).
- Duplicate incident detection flags candidate without auto-merging (`PASS`).
- Prompt-injection `"untrusted data"` system rule + redacted error logs verified in `test_hardening.py` (`PASS`).
- Live secret scan & `.env` exclusion verified before commit (`PASS`).

### Phase 8 — Database Persistence & Supabase Check
- Local SQLite persistence across conversations, restarts, language preference (`preferred_language` confirmed persisting across fresh Playwright context!), and incident creation (`PASS`).
- Transaction rollback test verified zero orphaned rows (`PASS`).
- Simulated DB unavailability returns `status: "unhealthy"` (`PASS`).
- Live Supabase PostgreSQL verified **read-only** (`PostgreSQL 17.12`, PostGIS `3.3.7` available but not enabled, `public` schema empty & untouched).

### Phase 9 — Performance & Failure Recovery
See [performance-report.md](performance-report.md). All failure fallbacks (timeout, HTTP 429, HTTP 500, HTTP 503 live, malformed JSON, truncated JSON recovery, empty response, DB down) verified.

### Phase 10 — PWA Verification (`vite preview`)
Screenshot: [phase10-offline-chatbot.png](screenshots/phase10-offline-chatbot.png).
- Manifest HTTP `200`, `display: standalone`, icons `192`/`512`/maskable all HTTP `200` (`PASS`).
- `sw.js` served HTTP `200`, active controller (`hasSWController: true`) by end of run (`PASS` / `PARTIAL` at initial 2.5 s check before controller claim completed).
- Sensitive API endpoints excluded from SW cache (`leaked: []`) (`PASS`).
- Offline reload serves app shell (`len=1432`) and honest `demo fallback` + `112` guidance (`PASS`).
- IndexedDB `jeevansetu-offline` (`drafts`, `keys`) uses non-extractable AES-GCM-256 key (`plaintextHidden: true`) (`PASS`).
- Browser console errors: `0` online, `3` expected `net::ERR_INTERNET_DISCONNECTED` while offline; `PAGE_ERRORS=0`.

---

## 3. Defects Found & Fixed (Phase 11)

| # | Defect | Root Cause | Fix Applied | Regression Verification |
| --- | --- | --- | --- | --- |
| 1 | `S09` missed `medical kit` for `"2 children hurt"` | `"hurt"` missing from `_RESOURCE_PATTERNS["medical kit"]` | Added `"hurt"` in `jeevansetu-backend/app/services/languages.py` | `test_evaluation_50.py` (`S09`) |
| 2 | `S14` returned `people_affected: None` for `"2 elderly citizens"` | `_PEOPLE_NUM_RE` lacked demographic nouns | Expanded regex with `elderly`, `citizens?`, `families`, `children`, `patients?`, etc. | `test_evaluation_50.py` (`S14`) |
| 3 | `S36` flagged `"nobody injured"` as `injuries_reported: True` | Substring `"injur"` checked before negation phrase | Checked negations (`nobody injured`, `no one injured`, etc.) first | `test_evaluation_50.py` (`S36`) |
| 4 | Regional offline fallback (`bho`) omitted emergency number `112` | `DemoAssistantProvider` report/fallback templates lacked `112` | Appended `" In immediate danger, call 112."` when absent in `assistant.py` | Verified live on `kha` HTTP 503 fallback (`112=True`) |
| 5 | Frontend `submitReport()` stripped non-`en|hi|ta` languages to `"en"` | Hardcoded `BACKEND_LANGS = ["en", "hi", "ta"]` | Derived `Set` from all 38 `LANGUAGES` in `frontend/src/lib/report.ts` | `tsc -b && vite build` |
| 6 | Admin assistant header badge hardcoded `"Deterministic demonstration responses"` | Ignored `useConversation().llmConnected` | Made badge dynamic in `frontend/src/pages/admin/Assistant.tsx` | Playwright screenshot `phase3-admin-assistant.png` |
| 7 | `ChatPanel` lacked RTL/wrapping attrs on bubbles & textarea | Missing `dir` and `overflow-wrap:anywhere` | Added `dir={rtl ? "rtl" : "auto"}` and `break-words [overflow-wrap:anywhere]` | Playwright Phase 4 Urdu RTL & 360px |
| 8 | `VoiceAssistantView` allowed double-click/Enter submit while pending & unguarded `▶ play` | Missing `conv.pending` / `speechSynthesisSupported()` guards | Added disabled/pending guard & synthesis support check | `tsc -b && vite build` & Phase 5 |
| 9 | `ReportReviewDialog` showed false `"Missing details: injuries, exact location"` | `lastExtracted?.missing_information?.length ? ...` treated empty array `[]` as falsy | Changed to `lastExtracted ? lastExtracted.missing_information : local.missing` in `ConversationContext.tsx` | `tsc -b && vite build` |
| 10 | SQLite lacked busy timeout; load test hit cross-loop `QueuePool` error | Missing `timeout=30` on SQLite `connect_args`; reused `TestClient` loop pool | Added `connect_args["timeout"] = 30` in `database.py` and `engine.dispose()` in load test | `141/141` pytest passing |

