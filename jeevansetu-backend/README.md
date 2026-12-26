# JeevanSetu AI — Backend API

**JeevanSetu AI** is a human-supervised, AI-assisted **Flood Intelligence and Rescue Coordination Platform** backend built with **FastAPI**, **Python 3.12+**, **SQLAlchemy 2.0 (async)**, **PostgreSQL + PostGIS**, **Alembic**, **Google Gemini AI**, and **FastAPI WebSockets**.

> [!IMPORTANT]
> **Safety & Decision-Support Notice**
> - Emergency verification, duplicate confirmation, priority overrides, and rescue-team dispatch ALWAYS remain under authorized human coordinator control.
> - Potential duplicates are NEVER automatically merged.
> - The rule-based priority engine is a prototype decision-support model, NOT an officially validated emergency triage standard.
> - Missing information is NEVER treated as evidence of safety.
> - Google Gemini is called strictly server-side; outages fall back cleanly to manual human review without losing emergency reports.
> - The flood-safety assistant answers ONLY from a curated general safety knowledge base and never fabricates live evacuation routes or shelter availability.

---

## Architecture Overview

```
jeevansetu-backend/
├── app/
│   ├── main.py                      # FastAPI app, CORS, health, /ws endpoint
│   ├── core/                        # config, database, security, permissions, exceptions, rate_limit
│   ├── api/
│   │   ├── dependencies.py          # JWT Bearer auth & RBAC dependencies
│   │   └── v1/
│   │       ├── api.py               # Aggregated v1 router
│   │       └── endpoints/           # auth, users, incidents, ai, teams, assignments, resources, analytics, notifications, maps
│   ├── models/                      # 11 normalized SQLAlchemy 2.0 ORM tables
│   ├── schemas/                     # Strict Pydantic v2 request/response schemas
│   ├── services/                    # Business logic, Gemini AI, duplicate detection, priority engine, rescue ops
│   ├── websocket/manager.py         # Authenticated role-filtered WebSocket ConnectionManager
│   ├── utils/                       # Geospatial math/GeoJSON, validators, helpers
│   └── middleware/                  # RequestID & structured HTTP logging
├── migrations/                      # Async Alembic migrations (PostGIS + GiST indexes)
├── scripts/seed_demo_data.py        # Clearly labelled SIMULATED flood demo data
├── tests/                           # Pytest unit & integration suite (mocked Gemini)
├── Dockerfile
├── docker-compose.yml
├── requirements.txt
├── requirements-optional.txt        # Optional Sentence Transformers semantic embeddings
├── FRONTEND_INTEGRATION.md          # Complete React PWA integration contract
└── postman_collection.json          # Ready-to-import Postman collection
```

### Key Architectural Decisions

1. **PostgreSQL + PostGIS first, SQLite dev/test compatible**: `GUID`, `PortableJSON` (`JSONB` on PG), and `GeoPoint` (`geography(POINT, 4326)` with GiST index on PG via `geoalchemy2`, `VARCHAR(128)` on SQLite) let production run true PostGIS spatial queries (`ST_DWithin`, `ST_Distance`) while local tests run seamlessly without an external DB server.
2. **Gemini REST Client (`httpx`)**: Calls Google Gemini's official `generateContent` endpoint strictly server-side with configurable timeouts, JSON fence stripping, Pydantic v2 validation, and zero bloated SDK dependencies.
3. **Hybrid Duplicate Similarity**: Combines geographic proximity + reporting time difference + text similarity. Automatically uses `sentence-transformers` when installed and `ENABLE_SENTENCE_TRANSFORMERS=true`, otherwise falls back to pure-Python TF-IDF cosine + token Jaccard similarity.
4. **Atomic Relief Inventory**: Uses conditional SQL `UPDATE ... WHERE available_quantity >= :qty` so concurrent allocations cannot create negative inventory.
5. **WebSockets & Rate Limiting**: In-memory implementations are used for the single-instance hackathon MVP. For multi-instance horizontal scaling, replace with shared Redis Pub/Sub and a Redis-backed rate limiter.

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

    incidents ||--o{ incident_updates : tracks
    incidents ||--o{ potential_duplicates : source_incident
    incidents ||--o{ potential_duplicates : candidate_incident
    incidents ||--o{ assignments : dispatched_to
    incidents ||--o{ resource_allocations : receives

    rescue_teams ||--o{ incidents : assigned_to
    rescue_teams ||--o{ assignments : handles
    rescue_teams ||--o{ resource_allocations : receives

    resources ||--o{ resource_allocations : allocated_from
```

**Normalized Tables (11):** `users`, `refresh_tokens`, `incidents`, `incident_updates`, `potential_duplicates`, `rescue_teams`, `assignments`, `resources`, `resource_allocations`, `notifications`, `audit_logs`.

---

## End-to-End Workflow

`Citizen Report` → `Gemini AI Extraction` → `Structured Incident` → `Duplicate Detection` → `Explainable Priority Recommendation` → `Human Verification` → `Rescue-Team Assignment` → `Team Acknowledgement` → `Response Tracking` → `Incident Resolution`

---

## Local Setup

### Option A: Docker Compose (Recommended — PostgreSQL + PostGIS)

```bash
cp .env.example .env
# Edit .env to set GEMINI_API_KEY and a strong JWT_SECRET_KEY
docker compose up --build
```

The container automatically runs `alembic upgrade head` and starts Uvicorn on `http://localhost:8000`.

### Option B: Local Python (SQLite Quick Dev / Testing)

```bash
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# Linux/macOS:
# source .venv/bin/activate

pip install -r requirements.txt
# Optional semantic embeddings:
# pip install -r requirements-optional.txt

# Quick local dev with SQLite:
$env:DATABASE_URL="sqlite+aiosqlite:///./jeevansetu_dev.db"
$env:ENVIRONMENT="development"
$env:JWT_SECRET_KEY="replace-with-a-random-32-plus-char-secret"
$env:GEMINI_API_KEY="your-gemini-api-key"

# Seed clearly labelled SIMULATED demo data:
python -m scripts.seed_demo_data

# Start API server:
uvicorn app.main:app --reload --port 8000
```

Interactive Swagger docs: `http://localhost:8000/docs`  
Health check: `http://localhost:8000/health`

---

## Database Migrations (Alembic)

```bash
# Apply migrations
alembic upgrade head

# Create a new migration after model changes
alembic revision --autogenerate -m "describe_change"

# Roll back one step
alembic downgrade -1
```

---

## Running Tests

Tests run against an isolated temporary SQLite DB with mocked Gemini responses (no paid API key required):

```bash
pytest -v
```

---

## Environment Variables

| Variable | Description | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL+asyncpg or SQLite+aiosqlite URL | `sqlite+aiosqlite:///./jeevansetu_dev.db` |
| `GEMINI_API_KEY` | Google Gemini API key (server-side ONLY) | `""` |
| `GEMINI_MODEL` | Gemini model ID | `gemini-2.0-flash` |
| `GEMINI_TIMEOUT_SECONDS` | HTTP timeout for Gemini requests | `20` |
| `JWT_SECRET_KEY` | Strong random signing secret | required in prod |
| `JWT_ALGORITHM` | JWT algorithm | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Access token TTL | `30` |
| `REFRESH_TOKEN_EXPIRE_DAYS` | Refresh token TTL | `7` |
| `FRONTEND_ORIGINS` | Comma-separated CORS origins | `http://localhost:5173,http://localhost:3000` |
| `ENVIRONMENT` | `development` / `staging` / `production` / `test` | `development` |
| `ENABLE_SENTENCE_TRANSFORMERS` | Use Sentence Transformers when installed | `false` |
| `DUPLICATE_RADIUS_METERS` | Duplicate spatial threshold | `1000` |
| `DUPLICATE_TIME_WINDOW_HOURS` | Duplicate time threshold | `24` |
| `PRIORITY_THRESHOLD_CRITICAL` | Score threshold for CRITICAL | `75` |
| `PRIORITY_THRESHOLD_HIGH` | Score threshold for HIGH | `50` |
| `PRIORITY_THRESHOLD_MEDIUM` | Score threshold for MEDIUM | `25` |

---

## Cloud Deployment (Render / Railway)

1. Provision a **PostgreSQL** database with the **PostGIS** extension enabled.
2. Set environment variables (`DATABASE_URL`, `GEMINI_API_KEY`, `JWT_SECRET_KEY`, `FRONTEND_ORIGINS`, `ENVIRONMENT=production`). `postgres://` URLs are automatically normalized to `postgresql+asyncpg://`.
3. Build from `Dockerfile`, or use startup command:
   ```bash
   alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
   ```
4. Configure health check path: `/health`.
5. Note: Mount persistent object storage (e.g., S3/Cloudflare R2) for `/app/uploads` in ephemeral cloud containers.
