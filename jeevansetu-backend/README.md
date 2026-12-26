# JeevanSetu AI — Backend API (FastAPI)

Async **FastAPI** backend for the human-supervised, AI-assisted **JeevanSetu AI Flood Intelligence and Rescue Coordination Platform**, built with **Python 3.12+**, **SQLAlchemy 2.0 (async)**, **PostgreSQL + PostGIS** (with SQLite compatibility for local development and tests), **GeoAlchemy2**, **Argon2**, and **JWT** rotation.

> [!IMPORTANT]
> **Safety & Decision-Support Notice**
> - Emergency verification, duplicate confirmation, priority overrides, and rescue-team dispatch always remain under authorized human coordinator control.
> - Potential duplicates are never automatically merged.
> - The rule-based priority engine is a prototype decision-support model, not an officially validated emergency triage standard.
> - Missing information is never treated as evidence of safety.
> - No paid AI provider is called by default; `GEMINI_*` settings exist only for a future authorized server-side integration.
> - The flood-safety assistant answers from a curated general safety knowledge base and never fabricates live evacuation routes or shelter availability.

---

## Architecture Overview

```text
jeevansetu-backend/
├── app/
│   ├── main.py                      # FastAPI app, CORS, /api/v1 router & health check
│   ├── seed.py                      # Fictional demo data seeder (development/test only)
│   ├── core/                        # config, database, security, permissions, exceptions, rate_limit
│   ├── api/
│   │   ├── deps.py                  # JWT Bearer auth & RBAC dependencies
│   │   └── routes/                  # auth, users, incidents, operations, assistant, analytics
│   ├── models/                      # 15 normalized SQLAlchemy 2.0 ORM tables
│   ├── schemas/                     # Strict Pydantic v2 request/response schemas
│   ├── services/                    # assistant protocol, duplicate detection, priority engine, audit
│   ├── utils/                       # Geospatial math/GeoJSON, validators, helpers
│   └── middleware/                  # RequestID & structured HTTP logging
├── tests/                           # Pytest workflow & API suite (8 tests, SQLite)
├── alembic.ini                      # Alembic config (migrations/ directory to be added)
├── pyproject.toml                   # Project, pytest, and ruff configuration
├── requirements.txt                 # Core runtime & test dependencies
├── requirements-optional.txt        # Optional Sentence Transformers semantic embeddings
└── .env.example                     # Environment configuration template
```

### Key Architectural Decisions

1. **PostgreSQL + PostGIS first, SQLite dev/test compatible**: `GUID`, `PortableJSON` (`JSONB` on PG), and `GeoPoint()` (`geography(POINT, 4326)` with automatic `ST_GeogFromText` binding on PostgreSQL via GeoAlchemy2 `.with_variant(String(128), "sqlite")`) let production run true PostGIS spatial columns while local tests run without an external DB server.
2. **Provider-independent Assistant Interface**: `app/services/assistant.py` defines an `AssistantProvider` protocol. Only a deterministic, clearly labelled demonstration provider is registered — no paid AI API is called. `GEMINI_*` settings are retained in `app/core/config.py` for future authorized server-side integration.
3. **Explainable Priority & Duplicate Detection**: Rule-based scoring tracks explicit unknown fields and never treats nulls as safe. Duplicate detection combines Haversine distance, reporting time window, and token Jaccard similarity, surfacing candidates for human review without auto-merging.
4. **Atomic Relief Inventory**: Uses conditional SQL `UPDATE ... WHERE available_quantity >= :qty` so concurrent allocations cannot create negative inventory.
5. **Idempotent Offline Sync**: `POST /api/v1/incidents` accepts an `Idempotency-Key` header persisted in `sync_receipts`, preventing duplicate incidents when offline drafts retry.
6. **In-Memory Rate Limiting**: Used for single-instance development/MVP; replace with shared Redis-backed rate limiting for multi-instance production deployments.

---

## Database ER Diagram

```mermaid
erDiagram
    users ||--o{ refresh_tokens : has
    users ||--o{ incidents : reports
    users ||--o{ incidents : verifies
    users ||--o{ notifications : receives
    users ||--o{ audit_logs : performs
    users ||--o| rescue_teams : leads
    users ||--o{ conversations : owns
    users ||--o{ sync_receipts : submits

    incidents ||--o{ incident_updates : tracks
    incidents ||--o{ potential_duplicates : source_incident
    incidents ||--o{ potential_duplicates : candidate_incident
    incidents ||--o{ assignments : dispatched_to
    incidents ||--o{ resource_allocations : receives
    incidents ||--o{ conversations : linked_to
    incidents ||--o{ sync_receipts : deduplicates

    rescue_teams ||--o{ incidents : assigned_to
    rescue_teams ||--o{ assignments : handles
    rescue_teams ||--o{ resource_allocations : receives

    resources ||--o{ resource_allocations : allocated_from
    conversations ||--o{ conversation_messages : contains
```

**Normalized Tables (15):** `users`, `refresh_tokens`, `incidents`, `incident_updates`, `potential_duplicates`, `rescue_teams`, `assignments`, `resources`, `resource_allocations`, `notifications`, `audit_logs`, `relief_shelters`, `conversations`, `conversation_messages`, `sync_receipts`.

---

## Local Setup & Tests

```bash
# With uv (Linux/macOS)
uv venv .venv --python 3.12 && uv pip install --python .venv/bin/python -r requirements.txt
cp .env.example .env          # optional; every setting has a safe development default
.venv/bin/uvicorn app.main:app --reload --port 8000
.venv/bin/python -m pytest -v
```

```powershell
# With Python venv (Windows PowerShell)
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env   # optional; defaults to SQLite in development
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
.\.venv\Scripts\python.exe -m pytest -v
```

- **OpenAPI / Swagger UI:** `http://localhost:8000/api/v1/docs`
- **Health Check:** `http://localhost:8000/api/v1/health`

In `ENVIRONMENT=development` and `test`, tables are created automatically and fictional demo accounts are seeded (`admin.demo@example.com`, `citizen.demo@example.com`, `rescue.demo@example.com`). `POST /api/v1/auth/demo-login` exists **only** in development/test.

---

## API Surface (`/api/v1` — 41 paths, 49 operations)

| Module | Endpoints |
| --- | --- |
| **Health** | `GET /health` |
| **Auth** | `POST /auth/register` (always `CITIZEN`), `/auth/login`, `/auth/refresh` (rotation), `/auth/logout`, `/auth/demo-login` (dev/test only), `GET /auth/me` |
| **Users** | `PATCH /users/me`; admin: `GET/POST /users`, `PATCH /users/{id}/status` |
| **Incidents** | `POST /incidents` (`Idempotency-Key` header), `GET /incidents` (citizens see only their own), `GET /incidents/map` (public GeoJSON, no contact data), `GET/PATCH /incidents/{id}`, `/{id}/history`, `/{id}/verify`, `/{id}/reject`, `/{id}/status`, `/{id}/priority`, `/{id}/duplicates` |
| **Incident fusion** | `GET /duplicates`, `POST /duplicates/{id}/review` (never auto-merged) |
| **Teams** | `GET/POST /teams`, `PATCH /teams/{id}`, `POST /teams/{id}/availability` |
| **Assignments** | `GET/POST /assignments` (requires verified incident), `POST /assignments/{id}/status` |
| **Resources** | `GET/POST /resources`, `PATCH /resources/{id}`, `GET/POST /resources/allocations` (atomic, prevents over-allocation), `POST /resources/allocations/{id}/status` |
| **Shelters** | `GET /shelters` (public); admin: `POST /shelters`, `PUT /shelters/{id}` |
| **Notifications** | `GET /notifications`, `POST /notifications/read-all`, `POST /notifications/{id}/read` |
| **Assistant** | `POST /assistant/chat` (shared text/voice thread), `GET /assistant/conversations/{id}`, `GET /assistant/safety`, `GET /assistant/capabilities` |
| **Analytics / audit** | `GET /analytics/overview`, `GET /audit-logs` (admin) |

---

## Environment Variables

See `.env.example` for the full template. Key variables:

| Variable | Description | Default |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql+asyncpg://...` or `sqlite+aiosqlite://...` | `sqlite+aiosqlite:///./jeevansetu_dev.db` |
| `ENVIRONMENT` | `development` / `staging` / `production` / `test` | `development` |
| `JWT_SECRET_KEY` | Strong random signing secret (required in production) | dev placeholder |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Access token TTL | `30` |
| `REFRESH_TOKEN_EXPIRE_DAYS` | Refresh token TTL | `7` |
| `FRONTEND_ORIGINS` | Comma-separated CORS origins | `http://localhost:5173,http://localhost:3000` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Reserved for future server-side Gemini integration | `""` / `gemini-2.0-flash` |
| `ENABLE_SENTENCE_TRANSFORMERS` | Optional semantic embeddings flag | `false` |
| `DUPLICATE_RADIUS_METERS` / `DUPLICATE_TIME_WINDOW_HOURS` | Duplicate detection thresholds | `1000` / `24` |
| `PRIORITY_THRESHOLD_CRITICAL` / `HIGH` / `MEDIUM` | Rule-based score cutoffs | `75` / `50` / `25` |
| `SEED_DEMO_ADMIN_EMAIL` / `SEED_DEMO_ADMIN_PASSWORD` | Config defaults (note: `app/seed.py` seeds `admin.demo@example.com` with `SEED_DEMO_ADMIN_PASSWORD`) | `admin@jeevansetu.example.com` / dev placeholder |

---

## Remaining Requirements

- Alembic `migrations/` directory (referenced by `alembic.ini`) before running against production PostgreSQL.
- `Dockerfile` and `docker-compose.yml` for containerized PostgreSQL + PostGIS deployment.
- Authenticated WebSocket server (`app/websocket/manager.py`) for real-time updates.
- Redis-backed rate limiting for multi-instance horizontal scaling.
- Persistent object storage (e.g., S3/Cloudflare R2) for media uploads.
- Authorized provider integrations for Google Gemini AI, email (password reset), SMS/push, telephony, STT/TTS, translation, and vision.
- Row-level security if migrating storage to Supabase.
