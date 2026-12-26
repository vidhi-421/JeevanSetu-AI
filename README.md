<div align="center">

![JeevanSetu AI — AI-Powered Flood Intelligence & Rescue Coordination](docs/images/banner.jpg)

# JeevanSetu AI

**AI-Powered Flood Intelligence and Rescue Coordination Platform**

[![Python](https://img.shields.io/badge/Python-3.12%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Async%20REST%20%2B%20WS-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL%20%2B%20PostGIS-Geospatial-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://postgis.net/)
[![Google Gemini](https://img.shields.io/badge/Google%20Gemini-Server--Side%20AI-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Pytest](https://img.shields.io/badge/Pytest-19%20Passed-0A9EDC?style=for-the-badge&logo=pytest&logoColor=white)](jeevansetu-backend/tests)
[![Docker](https://img.shields.io/badge/Docker-Compose%20Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](jeevansetu-backend/docker-compose.yml)

[Architecture](#architecture--workflow) · [Screenshots](#platform-previews) · [Capabilities](#key-capabilities) · [Quick Start](#quick-start) · [Documentation](#documentation)

</div>

---

## Overview

**JeevanSetu AI** is a human-supervised decision-support backend built for rapid flood emergency response. It converts unstructured citizen emergency reports (in English, Hindi, or Tamil) into structured, geolocated, explainably prioritized incident records—helping coordinators identify potential duplicate reports, verify emergencies, and dispatch rescue teams and relief supplies in real time.

> [!IMPORTANT]
> **Human-Supervised Safety & Governance Principles**
> - **Human-in-the-Loop Control:** Emergency verification, duplicate confirmation, priority overrides, and rescue-team dispatch **always remain under authorized human coordinator control**.
> - **No Auto-Merging:** Potential duplicate reports are surfaced with similarity evidence for human review and are **never automatically merged**.
> - **Transparent Priority Scoring:** The rule-based priority engine is a **prototype decision-support model** (not an officially validated emergency triage standard). Missing information is **never treated as evidence of safety**.
> - **Grounded Safety Guidance:** The flood-safety assistant answers **strictly from a curated knowledge base** and never fabricates live evacuation routes or shelter availability.
> - **Resilient Outage Fallback:** If Google Gemini is unavailable, citizen emergency reports are preserved intact and routed to manual human review.
> - **Simulated Demo Data:** All seeded demo incidents are explicitly flagged (`is_simulated=true`).

---

## Platform Previews

### 1. Coordinator Operations Dashboard *(React PWA Integration Target)*

> Concept preview illustrating how the independently developed React.js PWA consumes JeevanSetu AI's live `/api/v1/maps/incidents` GeoJSON, `/api/v1/analytics/*`, and `/ws` WebSocket streams.

![JeevanSetu AI Flood Intelligence Dashboard Concept](docs/images/dashboard-concept.jpg)

---

### 2. OpenAPI v1 Endpoint Surface *(59 Endpoints Across 12 Modules)*

Captured directly from the live FastAPI `app.openapi()` specification:

![JeevanSetu AI OpenAPI v1 Endpoint Surface](docs/images/api-endpoints.png)

---

### 3. Live Verification, Health Check & Privacy-Safe GeoJSON

Verified against the isolated Pytest suite (`19 passed`), `/health`, and `/api/v1/maps/incidents` (which intentionally strips `contact_name`, `contact_phone`, and `reporter_id` from public map payloads):

![JeevanSetu AI Backend Verification and Pytest Results](docs/images/verification-tests.png)

---

## Architecture & Workflow

```mermaid
flowchart LR
    A[Citizen Report<br/>EN / HI / TA] --> B[Google Gemini AI<br/>Server-Side Extraction]
    B -->|Success| C[Structured Incident<br/>Pydantic v2 Validated]
    B -->|Outage Fallback| C2[Preserved Report<br/>REVIEW_REQUIRED]
    C --> D[Duplicate Detector<br/>Geo + Time + Text]
    C2 --> D
    D --> E[Explainable Priority<br/>Rule-Based Prototype]
    E --> F{Human Coordinator<br/>Verify / Override}
    F -->|Verified| G[Rescue Team Assigned]
    G --> H[Team Acknowledged<br/>& Live Tracking WS]
    H --> I[Incident Resolved]
```

### Repository Structure

```text
Jeevansetu AI/
├── docs/
│   └── images/                  # README banner, concept dashboard, and live API screenshots
├── jeevansetu-backend/          # FastAPI + PostGIS + Gemini AI backend
│   ├── app/
│   │   ├── api/                 # Versioned REST v1 routers & RBAC dependencies
│   │   ├── core/                # Config, database, JWT/Argon2 security, rate limits, errors
│   │   ├── middleware/          # X-Request-ID & structured HTTP request logging
│   │   ├── models/              # 11 normalized SQLAlchemy 2.0 ORM tables
│   │   ├── schemas/             # Strict Pydantic v2 request/response contracts
│   │   ├── services/            # Gemini AI, duplicates, priority, rescue ops, resources
│   │   ├── utils/               # Geospatial Haversine/GeoJSON helpers & validators
│   │   └── websocket/           # Authenticated role-filtered WebSocket ConnectionManager
│   ├── migrations/              # Async Alembic migrations (PostGIS + GiST indexes)
│   ├── scripts/                 # Clearly labelled SIMULATED demo data seeder
│   ├── tests/                   # 19 Pytest unit & integration tests (mocked Gemini)
│   ├── Dockerfile
│   ├── docker-compose.yml       # PostGIS 16 + FastAPI stack
│   ├── FRONTEND_INTEGRATION.md  # Complete React.js PWA integration contract
│   ├── postman_collection.json  # Ready-to-import Postman collection
│   └── README.md                # Detailed backend documentation & ER diagram
└── README.md
```

---

## Key Capabilities

| Module | Highlights |
|---|---|
| **Authentication & RBAC** | Argon2id password hashing, JWT access tokens + rotating refresh tokens with DB revocation, audit logging, and strict `CITIZEN`, `RESCUE_TEAM`, and `ADMIN` guards |
| **Incident Management** | Validated finite-state lifecycle (`REPORTED` → `AI_PROCESSED` / `REVIEW_REQUIRED` → `VERIFIED` → `ASSIGNED` → `TEAM_ACKNOWLEDGED` → `IN_PROGRESS` → `RESOLVED`), update history, and magic-byte-validated image uploads (`JPEG`/`PNG`/`WebP`) |
| **Google Gemini AI** | Server-side REST integration for structured JSON extraction, reported-vs-verified coordinator summaries, `en`/`hi`/`ta` translation preserving original text, and retrieval-grounded flood-safety Q&A |
| **Duplicate Detection** | 3-signal similarity (`PostGIS ST_DWithin` / Haversine + time window + optional Sentence Transformers or TF-IDF/Jaccard hybrid) queued for human review |
| **Explainable Priority** | Deterministic, configurable scoring across trapped counts, injuries, medical needs, vulnerable groups, and flood hazard indicators with explicit unknown-field tracking |
| **Rescue & Relief Ops** | Team availability tracking, human-gated dispatch, acknowledgement/completion syncing, atomic inventory allocation preventing negative stock, and coordinator KPI analytics |
| **Geospatial & Real-Time** | PostGIS `GEOGRAPHY(POINT, 4326)` with GiST indexes, bounding-box queries, privacy-safe RFC 7946 GeoJSON for Leaflet, and authenticated `/ws?token=<JWT>` WebSockets |

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Language & Framework** | Python 3.12+, FastAPI, Uvicorn |
| **Database & Geospatial** | PostgreSQL 16 + PostGIS 3.4 (SQLite fallback for local dev/tests) |
| **ORM & Migrations** | SQLAlchemy 2.0 (async), GeoAlchemy2, Alembic |
| **Validation** | Pydantic v2 |
| **AI Provider** | Google Gemini API (server-side REST via `httpx`) |
| **Security** | PyJWT, Argon2 (`argon2-cffi`), sliding-window rate limiting |
| **Real-Time** | FastAPI WebSockets |
| **Testing & Containers** | Pytest, `pytest-asyncio`, Docker & Docker Compose |

---

## Quick Start

### Option A: Docker Compose *(PostgreSQL + PostGIS — Recommended)*

```bash
cd jeevansetu-backend
cp .env.example .env
# Set GEMINI_API_KEY and a strong JWT_SECRET_KEY in .env
docker compose up --build
```

The container automatically runs `alembic upgrade head` and starts the API on `http://localhost:8000`.

### Option B: Local Python *(SQLite Quick Dev)*

```bash
cd jeevansetu-backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# Linux / macOS:
# source .venv/bin/activate

pip install -r requirements.txt

# Configure local SQLite environment (Windows PowerShell)
$env:DATABASE_URL="sqlite+aiosqlite:///./jeevansetu_dev.db"
$env:ENVIRONMENT="development"
$env:JWT_SECRET_KEY="replace-with-a-random-32-plus-char-secret"

# Seed clearly labelled SIMULATED demo data
python -m scripts.seed_demo_data

# Start API server
uvicorn app.main:app --reload --port 8000
```

- **Swagger UI:** `http://localhost:8000/docs`
- **ReDoc:** `http://localhost:8000/redoc`
- **Health Check:** `http://localhost:8000/health`
- **REST API Base:** `http://localhost:8000/api/v1`
- **WebSocket:** `ws://localhost:8000/ws?token=<ACCESS_TOKEN>`

### Running Tests

```bash
cd jeevansetu-backend
pytest -v
```

---

## Documentation

- [Backend Architecture, ER Diagram & Deployment Guide](jeevansetu-backend/README.md)
- [React.js PWA Frontend Integration Contract](jeevansetu-backend/FRONTEND_INTEGRATION.md)
- [Postman Collection (Import-Ready)](jeevansetu-backend/postman_collection.json)
- [Environment Configuration Template](jeevansetu-backend/.env.example)

---

<div align="center">

Built for national-level hackathon evaluation · Human-Supervised Flood Intelligence

</div>
