# JeevanSetu AI — Remaining Limitations & Action Items

**Date:** 2026-12-27

## 1. Security Action Required (HIGH PRIORITY)
- **Rotate `GEMINI_API_KEY` in Google AI Studio:** During an earlier environment check, the user's open editor tab for `jeevansetu-backend/.env.example` contained a live Gemini key that was printed into raw terminal output before `.env.example` was restored blank via `git checkout -- jeevansetu-backend/.env.example`.
  - Close and reload the `.env.example` editor tab so it does not re-save the key.
  - Generate a replacement key, update only the gitignored `jeevansetu-backend/.env`, and revoke the exposed key.
  - No key was committed to Git (`git ls-remote` / staged secret scan enforced).

## 2. Live Multilingual Verification Gaps
- **`bho` (Bhojpuri) and `kha` (Khasi):** Both hit transient upstream `HTTP 503` during the strict 14-request Phase 2 cap and were left un-retried to honor the ceiling. Re-run 2 single live probes later when Gemini capacity stabilizes.
- **Native-speaker review required:** Regional/low-resource replies from `gemini-3.5-flash-lite` showed real issues despite HTTP `200`:
  - `hne` (Chhattisgarhi): replied in Roman script instead of Devanagari.
  - `raj` / `mwr`: leaned heavily toward standard Hindi.
  - `trp` (Kokborok), `grt` (Garo), `tcy` (Tulu): awkward or garbled phrasing; Kokborok & Kumaoni also truncated JSON (cleanly recovered) and lacked offline lexicon entries for `trp` flood vocabulary and `kfy` `जन`/`मान्स`.
- **Offline fallback templates:** Only `en`, `hi`, and `hinglish` have dedicated offline reply templates; the other 35 languages display a clearly labelled English/Hindi fallback plus `112`.

## 3. UI / UX Minor Observations (Non-Blocking)
- **Mixed-direction punctuation under Urdu RTL:** Setting `document.documentElement.dir = "rtl"` flips English fallback strings (e.g., `?Hello! How can I help you`, `.voice assistant`, `am 11:28`). Wrapping untranslated English UI strings in `<bdi>` or `dir="ltr"` would polish RTL typography.
- **Floating launcher toast overlap:** On `1366×768`, transient sign-in toast notifications temporarily overlap the top-right edge of the opened floating `ChatLauncher` header.
- **Mobile action toolbar horizontal scroll:** At `360px`, the secondary chat toolbar (`New conversation | Clear conversation | Switch to Voice…`) scrolls horizontally inside its `overflow-x-auto` container (page-level `scrollWidth === 360`, zero viewport overflow).

## 4. Hardware, External Providers & Database Deployment
- **Voice hardware not tested:** Browser STT/TTS and `getUserMedia` were tested with Playwright mocks only. Real device microphone capture, background flood noise, mobile Safari/iOS WebKit speech limitations, and audible speaker playback remain untested.
- **No real telephony provider:** `CallingAgent.tsx` and `/api/v1/assistant/capabilities` reflect `telephony: { provider: null, connected: false }`. Real telephone calls are **not** implemented or tested.
- **Live Supabase schema uninitialized:** Supabase PostgreSQL (`17.12`, PostGIS `3.3.7` available) passed read-only connectivity, but its `public` schema is intentionally empty and untouched. Production migrations require explicit approval.
- **Anonymous conversation UUID access:** Public unauthenticated conversations (`user_id=None`) rely on unguessable UUIDv4 IDs. Authenticated conversations enforce strict owner-only `403` isolation.
- **Typo tolerance in deterministic offline extractor:** Extreme misspellings (`amblnce`, `flod`, `fodo`) rely on the live LLM rather than offline regex extraction.
- **Concurrent write scaling:** Local SQLite queues writes (~`3.7 s` avg at 50 concurrent mocked-Gemini requests); deploy on PostgreSQL for real traffic bursts.
- **PWA service worker initial claim timing:** On cold first load (`registerType: "prompt"`), `navigator.serviceWorker.getRegistrations()` returned `0` at `2.5 s` before activating later in the session (`hasSWController: true`, offline reload verified).
- **Bundle chunk warning:** Vite reports `index-*.js` > `500 kB` (non-blocking optimization opportunity via code splitting).

