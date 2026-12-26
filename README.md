# JeevanSetu AI

**AI-Powered Flood Intelligence and Rescue Coordination Platform**

JeevanSetu AI is a human-supervised decision-support platform that transforms citizen-submitted flood emergency reports into structured, prioritized, geolocated incidents—helping coordinators detect possible duplicates, verify emergencies, and dispatch rescue teams in real time.

> [!IMPORTANT]
> **Human-Supervised Safety Principles**
> - Emergency verification, duplicate confirmation, priority overrides, and rescue-team dispatch **always remain under authorized human control**.
> - Potential duplicate reports are **never automatically merged**.
> - The priority scoring engine is a **prototype decision-support model**, not an officially validated emergency triage standard.
> - Missing information is **never treated as evidence of safety**.
> - The flood-safety assistant answers **only from a curated knowledge base** and never fabricates live evacuation routes or shelter availability.
> - Simulated demo data is explicitly flagged (`is_simulated=true`).

---

## Repository Structure

```text
Jeevansetu AI/
├── jeevansetu-backend/          # FastAPI + PostGIS + Gemini AI backend
│   ├── app/                     # Routers, models, schemas, services, WebSockets, middleware
│   ├── migrations/              # Async Alembic migrations (PostgreSQL + PostGIS)
│   ├── scripts/                 # Clearly labelled simulated demo data seeder
│   ├── tests/                   # Pytest unit & integration suite (mocked Gemini)
│   ├── Dockerfile
│   ├── docker-compose.yml       # PostgreSQL/PostGIS + API stack
│   ├── FRONTEND_INTEGRATION.md  # Complete React.js PWA integration contract
│   ├── postman_collection.json  # Ready-to-import Postman API collection
│   └── README.md                # Detailed backend documentation & ER diagram
└── README.md
```

---

## End-to-End Workflow

```text
Citizen Report
   → Google Gemini AI Extraction (English / Hindi / Tamil)
   → Structured Incident Record
   → Potential Duplicate Detection (Geo + Time + Text Similarity)
   → Explainable Priority Recommendation (Rule-Based Prototype)
   → Human Coordinator Verification
   → Rescue-Team Assignment
   → Team Acknowledgement
   → Real-Time Response Tracking (WebSockets)
   → Incident Resolution
```

---

## Key Capabilities

- **Role-Based Security:** JWT authentication with Argon2 password hashing, rotating refresh tokens, revocation on logout, audit logging, and strict `CITIZEN`, `RESCUE_TEAM`, and `ADMIN` authorization.
- **Flood Incident Management:** Full validated status lifecycle, update history, ownership isolation, and magic-byte-validated image uploads (`JPEG`/`PNG`/`WebP`).
- **Google Gemini AI (Server-Side Only):** Structured JSON extraction (Pydantic v2 validated), factual coordinator summaries distinguishing reported vs. verified info, `en`/`hi`/`ta` translation preserving original reports, and retrieval-grounded flood-safety Q&A with safe outage fallbacks.
- **Geospatial Intelligence:** PostgreSQL + PostGIS (`GEOGRAPHY(POINT, 4326)` with GiST indexes), proximity search, bounding-box filtering, and privacy-safe RFC 7946 GeoJSON for Leaflet maps.
- **Duplicate Detection:** 3-signal scoring (proximity + time window + optional Sentence Transformers or TF-IDF/Jaccard hybrid) queued for human review.
- **Rescue & Relief Operations:** Team management, human-gated dispatch, acknowledgement/completion tracking, atomic inventory allocation preventing negative stock, and coordinator KPI analytics.
- **Real-Time Communication:** Authenticated WebSocket stream (`/ws?token=<JWT>`) with role- and user-filtered event broadcasts.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend Framework | Python 3.12+, FastAPI, Uvicorn |
| Database | PostgreSQL + PostGIS (SQLite fallback for quick local dev/tests) |
| ORM & Migrations | SQLAlchemy 2.0 (async), GeoAlchemy2, Alembic |
| Validation | Pydantic v2 |
| AI Provider | Google Gemini API (server-side REST via `httpx`) |
| Auth & Security | PyJWT, Argon2 (`argon2-cffi`), sliding-window rate limiting |
| Real-Time | FastAPI WebSockets |
| Testing | Pytest + pytest-asyncio |
| Deployment | Docker & Docker Compose (Render / Railway compatible) |

---

## Quick Start

### Option A: Docker Compose (PostgreSQL + PostGIS)

```bash
cd jeevansetu-backend
cp .env.example .env
# Set GEMINI_API_KEY and a strong JWT_SECRET_KEY in .env
docker compose up --build
```

### Option B: Local Python (SQLite Quick Dev)

```bash
cd jeevansetu-backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# Linux / macOS:
# source .venv/bin/activate

pip install -r requirements.txt

# Run with SQLite for local development
# (Windows PowerShell)
$env:DATABASE_URL="sqlite+aiosqlite:///./jeevansetu_dev.db"
$env:ENVIRONMENT="development"
$env:JWT_SECRET_KEY="replace-with-a-random-32-plus-char-secret"

# Seed clearly labelled SIMULATED demo data
python -m scripts.seed_demo_data

# Start API server
uvicorn app.main:app --reload --port 8000
```

- **Swagger UI:** `http://localhost:8000/docs`
- **Health Check:** `http://localhost:8000/health`
- **Base API Prefix:** `http://localhost:8000/api/v1`

### Running Tests

```bash
cd jeevansetu-backend
pytest -v
```

Tests run against an isolated temporary SQLite database with mocked Gemini responses—no live database or paid API key required.

---

## Documentation Links

- [Backend Documentation & ER Diagram](jeevansetu-backend/README.md)
- [React.js PWA Frontend Integration Contract](jeevansetu-backend/FRONTEND_INTEGRATION.md)
- [Postman Collection](jeevansetu-backend/postman_collection.json)
- [Environment Template](jeevansetu-backend/.env.example)

---

## License

Developed for hackathon demonstration purposes.
