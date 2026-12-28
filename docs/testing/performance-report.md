# JeevanSetu AI — Chatbot Performance & Reliability Report

**Date:** 2026-12-27  
**Backend Stack:** FastAPI + Async SQLAlchemy 2.0 + `aiosqlite` (local SQLite)  
**Test Harness:** `jeevansetu-backend/tests/test_security_and_db.py::test_concurrent_chatbot_load_mocked_gemini` (`httpx.AsyncClient` + `ASGITransport`, mocked Gemini with `10 ms` artificial latency, zero live API calls).

---

## 1. Concurrent Synthetic User Load Results (SQLite, Mocked Gemini)

| Concurrent Users | Avg Latency (ms) | P95 Latency (ms) | Error Rate | Unique Conversations | Peak `tracemalloc` Memory (MB) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 771.97 | 1,126.29 | `0 / 10` (`0%`) | 10 / 10 | 1.09 |
| 25 | 1,692.07 | 2,843.46 | `0 / 25` (`0%`) | 25 / 25 | 2.60 |
| 50 | 3,703.83 | 6,118.37 | `0 / 50` (`0%`) | 50 / 50 | 5.01 |

### Engineering Interpretation
- **Reliability & isolation:** Zero dropped requests and strict 1:1 conversation isolation across all three burst levels (`10`, `25`, `50`).
- **Memory footprint:** Linear, modest Python heap growth (`~0.1 MB` per concurrent request inside `tracemalloc`). Note this excludes OS/process baseline RSS.
- **Latency bottleneck:** SQLite serializes writes through a single file lock. Adding `connect_args["timeout"] = 30` eliminated lock failures under burst load, while causing latency to queue linearly (~`74 ms` effective write turn per request under `50` concurrent callers).
- **Production recommendation:** Use Supabase PostgreSQL (already verified read-only at `PostgreSQL 17.12` with `pool_size=5, max_overflow=10`) with Alembic migrations before handling real multi-user concurrent emergency traffic.

## 2. Live Gemini Single-Request Latency (Phase 2)

Across the `12` successful live `gemini-3.5-flash-lite` regional calls:
- **Fastest:** `1.13 s` (`mwr`)
- **Slowest:** `3.85 s` (`awa`)
- **Typical median:** `~1.8 s`
- **Fallback on upstream `503`:** `1.52 s` (`kha`), `2.09 s` (`bho`) — graceful degradation without user-visible HTTP 5xx.

## 3. Failure Recovery Verification Matrix

| Failure Scenario | Expected Behavior | Actual Result | Mode | Status |
| --- | --- | --- | --- | --- |
| Internet disconnected | App shell loads via SW; honest `demo fallback` + `112` | Verified offline reload (`len=1432`), amber offline banner, `demo fallback` | Playwright `setOffline(true)` | PASS |
| Gemini timeout | Graceful demo fallback, redacted logs | HTTP `200`, `is_demo=True`, timeout logged safely | Offline pytest | PASS |
| Gemini HTTP `429` | Graceful demo fallback, zero key leak | HTTP `200`, `is_demo=True`, `429` logged | Offline pytest | PASS |
| Gemini HTTP `500` | Graceful demo fallback | HTTP `200`, `is_demo=True` | Offline pytest | PASS |
| Gemini HTTP `503` | Graceful demo fallback with `112` | Verified live on `kha` (`112=True`, `is_demo=True`) | Live Gemini | PASS |
| Malformed JSON | Never leak raw JSON braces; fallback cleanly | Verified in `test_multilingual.py` | Offline pytest | PASS |
| Truncated JSON | Regex-recover `"reply"` string without braces | Verified live on `kfy` & `trp` (and prior `pa`/`te`/`sat`) | Live Gemini | PASS |
| Empty Gemini response | Fallback to `DemoAssistantProvider` | HTTP `200`, `is_demo=True` | Offline pytest | PASS |
| Database unavailable | Health check reports `unhealthy`, no crash | `check_database_health()["status"] == "unhealthy"` | Offline pytest | PASS |
| Transaction rollback | Zero uncommitted records persisted | `cnt == 0` after rollback | Offline pytest | PASS |
| Backend restart recovery | Persisted threads & user language survive | Verified in `test_hardening.py` + fresh browser context `ur` persistence | Offline + Playwright | PASS |

