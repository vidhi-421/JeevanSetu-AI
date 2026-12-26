import { openDB, type IDBPDatabase } from "idb";

/**
 * Offline emergency drafts in IndexedDB.
 * Payloads are encrypted with AES-GCM using a non-extractable key that never leaves the browser's
 * key store, and drafts expire after 72 hours.
 */
export type DraftStatus = "SAVED_OFFLINE" | "WAITING" | "SYNCING" | "SUBMITTED" | "FAILED";

export interface DraftPayload {
  title: string;
  description: string;
  language: string;
  category: string;
  area: string;
  lat: number;
  lng: number;
  peopleAffected: number | null;
  peopleTrapped: number | null;
  injuries: boolean | null;
  vulnerable: string[];
  contactPhone?: string;
}

export interface DraftRecord {
  id: string;
  createdAt: number;
  status: DraftStatus;
  attempts: number;
  lastError?: string;
  backendId?: string;
  localIncidentId?: string;
  summary: string;
  iv: Uint8Array;
  cipher: ArrayBuffer;
}

const TTL_MS = 72 * 3600 * 1000;
let dbp: Promise<IDBPDatabase> | null = null;
const db = () =>
  (dbp ??= openDB("jeevansetu-offline", 1, {
    upgrade(d) {
      d.createObjectStore("drafts", { keyPath: "id" });
      d.createObjectStore("keys");
    },
  }));

async function key(): Promise<CryptoKey> {
  const d = await db();
  const existing = (await d.get("keys", "drafts")) as CryptoKey | undefined;
  if (existing) return existing;
  const k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  await d.put("keys", k, "drafts");
  return k;
}

export async function saveDraft(payload: DraftPayload, status: DraftStatus = "SAVED_OFFLINE"): Promise<DraftRecord> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), new TextEncoder().encode(JSON.stringify(payload)));
  const rec: DraftRecord = {
    id: crypto.randomUUID(), createdAt: Date.now(), status, attempts: 0,
    summary: `${payload.title} — ${payload.area}`, iv, cipher,
  };
  await (await db()).put("drafts", rec);
  notify();
  return rec;
}

export async function readDraft(rec: DraftRecord): Promise<DraftPayload> {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: rec.iv as BufferSource }, await key(), rec.cipher);
  return JSON.parse(new TextDecoder().decode(plain));
}

export async function listDrafts(): Promise<DraftRecord[]> {
  const d = await db();
  const all = (await d.getAll("drafts")) as DraftRecord[];
  const fresh: DraftRecord[] = [];
  for (const r of all) {
    if (Date.now() - r.createdAt > TTL_MS) await d.delete("drafts", r.id);
    else fresh.push(r);
  }
  return fresh.sort((a, b) => b.createdAt - a.createdAt);
}

export async function updateDraft(id: string, patch: Partial<DraftRecord>) {
  const d = await db();
  const rec = (await d.get("drafts", id)) as DraftRecord | undefined;
  if (!rec) return;
  await d.put("drafts", { ...rec, ...patch });
  notify();
}

export async function deleteDraft(id: string) {
  await (await db()).delete("drafts", id);
  notify();
}

const listeners = new Set<() => void>();
export const onDraftsChange = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const notify = () => listeners.forEach((fn) => fn());
