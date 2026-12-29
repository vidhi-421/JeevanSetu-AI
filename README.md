![JeevanSetu AI — AI-Powered Flood Intelligence & Rescue Coordination](./docs/images/banner.jpg)

# JeevanSetu AI — Human-Centric Flood Intelligence & Rescue Coordination

**AI-Powered Flood Intelligence and Rescue Coordination Platform** — connecting citizens, command centers, and rescue teams during floods across India.

[![React](https://img.shields.io/badge/React-19%20%2B%20TypeScript-61DAFB?style=for-the-badge&logo=react&logoColor=142D38)](https://react.dev/)
[![Python](https://img.shields.io/badge/Python-3.12%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Async%20REST-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL%20%2B%20PostGIS-Geospatial-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://postgis.net/)
[![Pytest](https://img.shields.io/badge/Pytest-8%20Passed-0A9EDC?style=for-the-badge&logo=pytest&logoColor=white)](./jeevansetu-backend/tests)

[Overview](#overview) · [Dashboard Preview](#dashboard-preview) · [Stack & Structure](#stack--repository-structure) · [Workflow](#end-to-end-incident-workflow) · [Quick Start](#quick-start) · [Experiences](#experiences) · [Documentation](#documentation--remaining-requirements)

---

## Overview

**JeevanSetu AI** is a human-supervised, full-stack decision-support platform built for rapid flood emergency response. It pairs an India-first React 19 Progressive Web App (PWA) with an async FastAPI backend to help citizens submit structured emergency reports (online or offline), surface potential duplicate reports, generate explainable priority recommendations, and support authorized coordinators and rescue teams in verifying emergencies and managing dispatch and relief supplies.

> [!IMPORTANT]
> **JeevanSetu AI does not replace official emergency services. In immediate danger, call 112.**
> - **Human-in-the-Loop Control:** Emergency verification, duplicate confirmation, priority overrides, and rescue-team dispatch always remain under authorized human coordinator control.
> - **No Auto-Merging:** Potential duplicate reports are surfaced with similarity evidence for human review and are never automatically merged.
> - **Transparent Priority Scoring:** The rule-based priority engine is a prototype decision-support model, not an officially validated emergency triage standard. Missing information is never treated as evidence of safety.
> - **Grounded Safety Guidance:** The flood-safety assistant answers from a curated general safety knowledge base and never fabricates live evacuation routes or shelter availability.

---

## Dashboard Preview

> **Demo Data Notice:** The screenshot below captures the current **JeevanSetu AI Administrator Rescue Command Center** (`/admin`) running with **simulated demonstration data** (`DEMO MODE • Simulated Emergency Data`). All KPIs, incident queues, map markers, flood-zone polygons, rescue team statuses, and resource inventory figures shown are fictional and deterministic for demonstration purposes—not live emergency reports.

![JeevanSetu AI Administrator Rescue Command Center — Simulated Demo Data](./docs/images/dashboard-concept.jpg)

---

## Stack & Repository Structure

| Layer | Stack | Path |
| --- | --- | --- |
| **Frontend (PWA)** | React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router 7, TanStack Query & Table, React Leaflet + OpenStreetMap, Radix UI primitives, Recharts, React Hook Form + Zod, Motion, i18next, `vite-plugin-pwa`, IndexedDB (`idb`) | `frontend/` |
| **Backend (API)** | FastAPI, Python 3.12+, SQLAlchemy 2.0 (async), PostgreSQL + PostGIS (or SQLite for local dev/tests), GeoAlchemy2, Argon2, JWT, Pytest | `jeevansetu-backend/` |
| **Figma Make Config** | Project metadata and dev/build scripts | `.figma/` |

```text
JeevanSetu-AI/
├── frontend/                  # React 19 + TypeScript + Vite PWA
│   ├── public/                # PWA icons, favicon, manifest assets
│   └── src/
│       ├── components/        # UI kit, layout, FloodMap, assistant (ChatPanel, VoiceOrb)
│       ├── data/              # Shared demonstration store, seed data, regions, flood zones
│       ├── i18n/              # 38 language configs (complete EN/HI + partial/planned)
│       ├── lib/               # Typed FastAPI client, session, extraction, priority
│       ├── offline/           # AES-GCM-encrypted IndexedDB drafts & idempotent sync
│       └── pages/             # Public, Admin, Citizen, and Rescue Team portals
├── jeevansetu-backend/        # FastAPI + SQLAlchemy 2.0 async backend
│   ├── app/
│   │   ├── api/               # Auth dependencies & /api/v1 route modules
│   │   ├── core/              # Config, database, JWT/Argon2 security, RBAC, rate limits, errors
│   │   ├── middleware/        # X-Request-ID & structured HTTP request logging
│   │   ├── models/            # 15 normalized SQLAlchemy 2.0 ORM tables
│   │   ├── schemas/           # Pydantic v2 request/response contracts
│   │   ├── services/          # Assistant protocol, duplicate detection, priority engine, audit
│   │   ├── utils/             # Geospatial math/GeoJSON, validators, helpers
│   │   ├── main.py            # FastAPI entrypoint, CORS, /api/v1/health
│   │   └── seed.py            # Fictional dev/test demo data seeder
│   ├── tests/                 # Pytest workflow & API verification suite
│   ├── .env.example           # Environment variable template
│   ├── alembic.ini            # Alembic configuration
│   └── requirements.txt       # Python dependencies
└── README.md
```

---

## End-to-End Incident Workflow

```mermaid
flowchart LR
    A[Citizen Report] --> B[Rule-Based Priority<br/>& Unknown Tracking]
    B --> C[Duplicate Candidate<br/>Detection]
    C --> D{Human Coordinator<br/>Verify / Override}
    D -->|Verified| E[Rescue Team Assigned]
    E --> F[Team Acknowledged<br/>& In Progress]
    F --> G[Mission Completed]
    G --> H[Admin Confirms<br/>Resolution]
```

---

## Quick Start

### 1. Backend (FastAPI)

**Linux / macOS (with `uv`):**

```bash
cd jeevansetu-backend
uv venv .venv --python 3.12
uv pip install --python .venv/bin/python -r requirements.txt
cp .env.example .env          # optional; all settings have safe development defaults
.venv/bin/uvicorn app.main:app --reload --port 8000
```

**Windows PowerShell:**

```powershell
cd jeevansetu-backend
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env   # optional; defaults to SQLite in development
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

- **OpenAPI / Swagger UI:** `http://localhost:8000/api/v1/docs`
- **OpenAPI JSON:** `http://localhost:8000/api/v1/openapi.json`
- **Health Check:** `http://localhost:8000/api/v1/health`
- **REST API Base:** `http://localhost:8000/api/v1`

### 2. Frontend (React 19 PWA — new terminal)

```bash
cd frontend
pnpm install --frozen-lockfile
pnpm dev                      # proxies /api -> http://127.0.0.1:8000 (override via BACKEND_URL)
```

Open `/sign-in` and choose a **demonstration role** (Administrator, Citizen, or Rescue Team).

### 3. Verification Checks

```bash
# Frontend TypeScript & production build
pnpm --dir frontend run typecheck
pnpm --dir frontend run build

# Backend tests (Linux/macOS)
cd jeevansetu-backend && .venv/bin/python -m pytest -v

# Backend tests (Windows PowerShell)
cd jeevansetu-backend; .\.venv\Scripts\python.exe -m pytest -v
```

---

## Experiences

- **Public website** — Home, About, How It Works, Features, Safety Guidelines, Contact, Sign In / Sign Up, Forgot / Reset Password.
- **Administrator Rescue Command Center** — Overview dashboard, Live Intelligence Map, Emergency Incidents, Rescue Teams, Resource Management (inventory, allocations, shelters, team requests), AI Calling Agent, Incident Fusion, Image Analysis, Analytics, Responsible AI, Settings, AI Assistant, Voice Assistant.
- **Citizen Emergency Portal** — Dashboard, Report Emergency (text, voice note, photo, GPS/map, preview, confirm), My Reports with status tracking, Relief Shelters, AI Chatbot, Voice Assistant, Safety Guidelines, Offline Drafts, Profile.
- **Rescue Team Portal** — Dashboard, Assigned Missions, Mission Details (map, route, status, resource requests, outcome), Map, Requests, History, Profile.

---

## Design System

Deep Ocean Teal tokens are defined in `frontend/src/styles.css` (`@theme`): gradient `#142D38 → #1D444E → #285C63`, accent `#6FA8AD`, canvas `#F4F7F7`, borders `#DCE5E7`, text `#172B36` / `#64748B`, critical `#DC2626`, warning `#D97706`, success `#15803D`. Typography uses Poppins for headings, system sans-serif for body text, and Noto fallbacks for Indian scripts. Shared primitives live in `frontend/src/components/ui`.

---

## Data Honesty

- Operational dashboards use a **simulated, deterministic demonstration dataset** (`frontend/src/data/seed.ts`), clearly labelled in the UI. Every page derives figures from the shared store (`frontend/src/data/store.tsx`), so workflows (report → verify → assign → mission → complete → confirm, allocations, fusion reviews) update all views, notifications, and the audit log together.
- Citizen reports, chatbot/voice conversations, and authentication use the **real FastAPI backend** when reachable. Reports are only marked as submitted after the backend confirms receipt; otherwise they are stored as offline drafts (AES-GCM-encrypted IndexedDB, 72 h TTL) or flagged as local demo only.
- No paid AI provider, telephony, speech, translation, vision, email, or SMS provider is connected. The chatbot uses deterministic demonstration responses; call records and image detections are labelled samples.
- Flood-zone polygons are simulated. Straight-line routes are estimates and never presented as safe routes.

---

## Languages

38 language options (all 22 scheduled Indian languages plus English, Hinglish, and 14 regional languages) are configured in `frontend/src/i18n/languages.ts` with separate capability flags for interface, chat, and speech:
- **Complete UI:** English, Hindi
- **Partial UI:** Gujarati, Marathi, Bengali, Tamil, Telugu, Urdu (RTL)
- **Planned UI:** Remaining languages fall back to English

---

## Environment Variables

- **Backend:** See [`jeevansetu-backend/.env.example`](./jeevansetu-backend/.env.example) (all settings have safe defaults for local development).
- **Frontend:** `BACKEND_URL` controls the Vite dev/preview proxy target (defaults to `http://127.0.0.1:8000`). No secrets belong in frontend code or env vars.
- Never commit `.env` files.

---

## Documentation & Remaining Requirements

- [Backend Architecture, ER Diagram & API Reference](./jeevansetu-backend/README.md)
- **Repository Visuals (`./docs/images/`):**
  - Banner: [`./docs/images/banner.jpg`](./docs/images/banner.jpg)
  - Current Administrator Dashboard (simulated demo data): [`./docs/images/dashboard-concept.jpg`](./docs/images/dashboard-concept.jpg)
  - Earlier backend prototype snapshots (for historical reference; current integrated API exposes 41 paths / 49 operations with 8 passing workflow tests): [`api-endpoints.png`](./docs/images/api-endpoints.png), [`verification-tests.png`](./docs/images/verification-tests.png)
- **Not yet implemented / planned:**
  - Alembic `migrations/` directory (referenced by `alembic.ini`) for production PostgreSQL deployments.
  - `Dockerfile` and `docker-compose.yml` for containerized PostgreSQL + PostGIS deployment.
  - Authenticated WebSocket push updates (`/ws`), Redis-backed rate limiting, and persistent object storage (e.g., S3/R2) for uploaded media.
  - Live AI/external provider integrations (Google Gemini, email/password reset, SMS/push, telephony, cloud STT/TTS, translation, vision).
  - Full UI translations for partial/planned languages and a dedicated production map tile provider (OpenStreetMap public tiles are for light use only).

---

Built for national-level hackathon evaluation · Human-Supervised Flood Intelligence mechanism

