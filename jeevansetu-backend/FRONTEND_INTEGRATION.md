# Frontend Integration Contract — JeevanSetu AI React.js PWA

This document defines the exact integration contract between the independently developed React.js Progressive Web App (PWA) and the JeevanSetu AI FastAPI backend.

---

## 1. Base URLs & CORS

- **Local API Base URL:** `http://localhost:8000/api/v1`
- **Local WebSocket URL:** `ws://localhost:8000/ws?token=<ACCESS_TOKEN>`
- **Swagger / OpenAPI Spec:** `http://localhost:8000/docs` and `http://localhost:8000/api/v1/openapi.json`
- **Production:** Configure via `VITE_API_BASE_URL` on the frontend and `FRONTEND_ORIGINS` (comma-separated, no trailing slashes) on the backend.

> **Security Rule:** The frontend MUST NEVER call the Google Gemini API directly or embed `GEMINI_API_KEY`. All AI operations go through `/api/v1/ai/*`.

---

## 2. Authentication Flow (JWT + Refresh Rotation)

1. **Register (`POST /auth/register`)** — Always creates a `CITIZEN` account regardless of any `role` field sent.
2. **Login (`POST /auth/login`)** — Returns `access_token`, `refresh_token`, `expires_in_seconds`, `expires_at`, and `user`.
3. **Authorized requests** — Send header:
   ```http
   Authorization: Bearer <access_token>
   ```
4. **Token Refresh (`POST /auth/refresh`)** — On `401 TOKEN_EXPIRED`, send `{ "refresh_token": "<token>" }`. The backend revokes the old refresh token and returns a **new** pair (`access_token` + `refresh_token`). Always replace both stored tokens!
5. **Logout (`POST /auth/logout`)** — Send `{ "refresh_token": "<token>" }` with Bearer header to revoke it.

---

## 3. Standard Error Format

All HTTP errors (`400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`, `503`) follow one envelope:

```json
{
  "error": {
    "code": "INVALID_STATUS_TRANSITION",
    "message": "Invalid status transition from VERIFIED to REPORTED",
    "details": {
      "current_status": "VERIFIED",
      "target_status": "REPORTED"
    },
    "request_id": "d2f6f0f0-8c9a-4e4b-9c35-2b1e10a7f6c9"
  }
}
```

Use `error.code` for programmatic UI handling and `error.request_id` for bug reports.

---

## 4. Pagination Envelope

Paginated endpoints (e.g., `GET /api/v1/incidents`) return:

```json
{
  "items": [ ... ],
  "pagination": {
    "page": 1,
    "page_size": 20,
    "total": 42,
    "total_pages": 3,
    "has_next": true,
    "has_prev": false
  }
}
```

---

## 5. Role Permissions Matrix

| Capability | `CITIZEN` | `RESCUE_TEAM` | `ADMIN` |
|---|---|---|---|
| Submit flood report | ✅ | ✅ | ✅ |
| View/edit own reports | ✅ | — | ✅ (all) |
| View assigned incidents | — | ✅ | ✅ (all) |
| Verify / reject / override priority | — | — | ✅ |
| View/review potential duplicates | — | — | ✅ |
| Create/manage rescue teams | — | Own availability/details | ✅ |
| Assign rescue team to verified incident | — | — | ✅ |
| Acknowledge & update assignment status | — | Own team | ✅ |
| Manage & allocate relief resources | — | Read-only | ✅ |
| View analytics endpoints | — | — | ✅ |
| Public GeoJSON map (`GET /maps/incidents`) | ✅ (no PII) | ✅ (no PII) | ✅ (no PII) |
| Rescue team map (`GET /maps/teams`) | — | ✅ | ✅ |
| Flood-safety assistant | ✅ | ✅ | ✅ |

---

## 6. Complete Endpoint Reference (`/api/v1`)

### Authentication
- `POST /auth/register` — `{ full_name, email, password, phone?, preferred_language? }` → `TokenResponse`
- `POST /auth/login` — `{ email, password }` → `TokenResponse`
- `POST /auth/refresh` — `{ refresh_token }` → `AccessTokenResponse`
- `POST /auth/logout` — `{ refresh_token? }` → `{ message }`
- `GET /auth/me` → `UserResponse`

### Users
- `GET /users/me`, `PATCH /users/me`
- `GET /users`, `POST /users` (Admin provisions `RESCUE_TEAM` / `ADMIN`), `PATCH /users/{user_id}/status`

### Incidents
- `POST /incidents` — Create report (triggers Gemini AI + explainable priority + duplicate check)
- `GET /incidents?page=1&page_size=20&status=&priority=&category=&date_from=&date_to=&search=&sort_by=reported_at&sort_order=desc`
- `GET /incidents/nearby?latitude=&longitude=&radius_meters=5000` (Admin)
- `GET /incidents/{incident_id}`
- `PATCH /incidents/{incident_id}`
- `POST /incidents/{incident_id}/verify` — `{ verified_priority?, override_reason?, remarks? }` (Admin)
- `POST /incidents/{incident_id}/reject` — `{ reason }` (Admin)
- `PATCH /incidents/{incident_id}/priority` — `{ verified_priority, reason }` (Admin override)
- `PATCH /incidents/{incident_id}/status` — `{ status, remarks? }` (validated lifecycle transition)
- `GET /incidents/{incident_id}/history`
- `GET /incidents/{incident_id}/duplicates` (Admin)
- `POST /incidents/{incident_id}/attachments` — `multipart/form-data` field `file` (`image/jpeg`, `image/png`, `image/webp`, max 5 MB)
- `GET /incidents/{incident_id}/attachments/{filename}`

### AI (Google Gemini — Server-Side Only)
- `POST /ai/extract` — `{ description, language }` → structured extraction JSON (`ai_generated: true`)
- `POST /ai/summarize` — `{ description, verified_facts?, language }` (Admin)
- `POST /ai/translate` — `{ text, source_language, target_language }` (`en`, `hi`, `ta`, `auto`)
- `POST /ai/safety-assistant` — `{ question, language }` (grounded KB only; never fabricates routes/shelters)
- `POST /ai/process-incident/{incident_id}` (Admin)

### Duplicate Detection
- `POST /duplicates/check/{incident_id}?radius_meters=&time_window_hours=` (Admin)
- `GET /duplicates/pending` (Admin)
- `POST /duplicates/{duplicate_id}/review` — `{ decision: "CONFIRMED_DUPLICATE" | "DISMISSED", notes? }` (Admin)

### Rescue Teams
- `POST /teams`, `GET /teams?availability_status=`, `GET /teams/{team_id}`, `PATCH /teams/{team_id}`, `PATCH /teams/{team_id}/availability`

### Assignments
- `POST /assignments` — `{ incident_id, team_id, instructions? }` (Admin; incident must be `VERIFIED`+)
- `GET /assignments?team_id=&incident_id=&status=`
- `GET /assignments/{assignment_id}`
- `PATCH /assignments/{assignment_id}/acknowledge` — `{ notes? }`
- `PATCH /assignments/{assignment_id}/status` — `{ status, progress_notes?, resource_requests? }`

### Relief Resources
- `POST /resources`, `GET /resources?category=&available_only=`, `GET /resources/{resource_id}`, `PATCH /resources/{resource_id}`
- `POST /resources/allocate` — `{ resource_id, quantity, incident_id?, team_id?, notes? }` (atomic, prevents negative stock)
- `GET /resources/allocations?resource_id=&incident_id=&team_id=`
- `PATCH /resources/allocations/{allocation_id}` — `{ status: "DISPATCHED" | "DELIVERED" | "RELEASED", notes? }`

### Analytics (Admin)
- `GET /analytics/overview`
- `GET /analytics/incidents`
- `GET /analytics/priorities`
- `GET /analytics/rescue-performance`
- `GET /analytics/resources`

### Geospatial Maps (Leaflet GeoJSON RFC 7946)
- `GET /maps/incidents?priority=&status=&date_from=&date_to=&bbox=min_lon,min_lat,max_lon,max_lat`
  - **Privacy:** Intentionally omits `contact_name`, `contact_phone`, and `reporter_id`.
- `GET /maps/teams?availability_status=&bbox=min_lon,min_lat,max_lon,max_lat` (Admin/Rescue)

### Notifications
- `GET /notifications?unread_only=false&limit=50`
- `PATCH /notifications/{notification_id}/read`

---

## 7. WebSocket Real-Time Events

Connect: `ws://<host>/ws?token=<ACCESS_TOKEN>`

Send `"ping"` periodically; server replies `{ "event": "PONG", "data": {} }`.

Server message format:
```json
{
  "event": "TEAM_ASSIGNED",
  "timestamp": "2026-12-26T15:00:00+00:00",
  "data": {
    "assignment_id": "...",
    "incident_id": "...",
    "team_id": "...",
    "team_name": "NDRF Sim-Unit Alpha",
    "status": "ASSIGNED"
  }
}
```

Events:
- `CONNECTED` (sent immediately upon auth)
- `NEW_INCIDENT` (Admins + reporter)
- `INCIDENT_VERIFIED` (Admins + reporter)
- `PRIORITY_UPDATED` (Admins + reporter)
- `TEAM_ASSIGNED` (Admins + assigned team leader + reporter)
- `TEAM_ACKNOWLEDGED` (Admins + reporter)
- `INCIDENT_STATUS_UPDATED` (Admins + assigned team leader + reporter)
- `RESOURCE_UPDATED` (Admins + rescue teams)
- `NEW_NOTIFICATION` (target user)

---

## 8. React Axios Example

```js
import axios from "axios";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1";

export const api = axios.create({
  baseURL: API_BASE,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    if (
      err.response?.status === 401 &&
      err.response?.data?.error?.code === "TOKEN_EXPIRED" &&
      !original._retry
    ) {
      original._retry = true;
      const refreshToken = localStorage.getItem("refresh_token");
      if (!refreshToken) return Promise.reject(err);
      const { data } = await axios.post(`${API_BASE}/auth/refresh`, {
        refresh_token: refreshToken,
      });
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("refresh_token", data.refresh_token);
      original.headers.Authorization = `Bearer ${data.access_token}`;
      return api(original);
    }
    return Promise.reject(err);
  }
);

// Upload flood image attachment
export async function uploadIncidentImage(incidentId, file) {
  const form = new FormData();
  form.append("file", file);
  return api.post(`/incidents/${incidentId}/attachments`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
}

// Fetch Leaflet GeoJSON
export async function fetchMapIncidents(bbox, priority) {
  const params = {};
  if (bbox) params.bbox = bbox; // "min_lon,min_lat,max_lon,max_lat"
  if (priority) params.priority = priority;
  const { data } = await api.get("/maps/incidents", { params });
  return data;
}
```
