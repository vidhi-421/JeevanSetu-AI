/** Thin typed client for the FastAPI backend (proxied at /api in dev). */
export const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, "") || "/api/v1";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const TOKEN_KEY = "jeevansetu.session";

export interface BackendUser {
  id: string;
  full_name: string;
  email: string;
  role: "ADMIN" | "CITIZEN" | "RESCUE_TEAM";
  preferred_language: string;
}

export interface Session {
  role: BackendUser["role"];
  name: string;
  email: string;
  userId: string;
  /** true when the session was issued by the real backend */
  backend: boolean;
  accessToken?: string;
  refreshToken?: string;
}

export function loadSession(): Session | null {
  try {
    return JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? "null");
  } catch {
    return null;
  }
}
export function saveSession(s: Session | null) {
  if (s) sessionStorage.setItem(TOKEN_KEY, JSON.stringify(s));
  else sessionStorage.removeItem(TOKEN_KEY);
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown; token?: string } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = init.token ?? loadSession()?.accessToken;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.json !== undefined) headers.set("Content-Type", "application/json");
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...init, headers, body: init.json !== undefined ? JSON.stringify(init.json) : init.body });
  } catch {
    throw new ApiError(0, "NETWORK", "Backend unreachable");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, body?.error?.code ?? `HTTP_${res.status}`, body?.error?.message ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  user: BackendUser;
}

export const toSession = (t: TokenResponse): Session => ({
  role: t.user.role,
  name: t.user.full_name,
  email: t.user.email,
  userId: t.user.id,
  backend: true,
  accessToken: t.access_token,
  refreshToken: t.refresh_token,
});

export interface ExtractedIncidentFields {
  category?: string | null;
  people_affected?: number | null;
  people_trapped?: number | null;
  injuries_reported?: boolean | null;
  medical_assistance_required?: boolean | null;
  vulnerable_groups?: string[];
  urgency_level?: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | null;
  urgency_indicators?: string[];
  required_resources?: string[];
  location_hint?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  missing_information?: string[];
}

export interface ChatApiResponse {
  conversation_id: string;
  reply: string;
  intent: string;
  suggested_action: string | null;
  sources: { id: string; title: string; content: string }[];
  provider: string;
  is_demo: boolean;
  emergency_reminder?: string;
  detected_language?: string;
  detected_script?: string;
  confidence?: number;
  is_mixed_language?: boolean;
  needs_clarification?: boolean;
  extracted?: ExtractedIncidentFields;
  language_support?: "supported" | "limited" | "fallback";
}

export const backendApi = {
  health: () => api<{ status: string; database: { status: string; dialect?: string }; demo_mode: boolean }>("/health"),
  login: (email: string, password: string) => api<TokenResponse>("/auth/login", { method: "POST", json: { email, password } }),
  register: (body: { full_name: string; email: string; password: string; phone?: string; preferred_language: string }) =>
    api<TokenResponse>("/auth/register", { method: "POST", json: body }),
  demoLogin: (role: Session["role"]) => api<TokenResponse>("/auth/demo-login", { method: "POST", json: { role } }),
  logout: (refresh_token?: string) => api("/auth/logout", { method: "POST", json: { refresh_token } }),
  updateMe: (body: { full_name?: string; phone?: string; preferred_language?: string }) => api<BackendUser>("/users/me", { method: "PATCH", json: body }),
  chat: (body: { message: string; language: string; channel: "text" | "voice"; conversation_id?: string }) =>
    api<ChatApiResponse>("/assistant/chat", { method: "POST", json: body }),
  languages: () => api<{ code: string; english: string; native: string; scheduled: boolean; speech_bcp47: string | null; gemini_support: string; demo_offline: string; rtl: boolean }[]>("/assistant/languages"),
  capabilities: () => api<Record<string, { provider: string | null; connected: boolean; note?: string; languages_total?: number }>>("/assistant/capabilities"),
  safety: () => api<{ id: string; topic: string; title: string; content: string }[]>("/assistant/safety"),
  createIncident: (body: Record<string, unknown>, idempotencyKey: string) =>
    api<{ id: string; status: string; recommended_priority: string }>("/incidents", { method: "POST", json: body, headers: { "Idempotency-Key": idempotencyKey } }),
  myIncidents: () => api<{ id: string; title: string; status: string; reported_at: string }[]>("/incidents"),
  incidentHistory: (id: string) => api<{ new_status: string; remarks: string | null; created_at: string }[]>(`/incidents/${id}/history`),
};
