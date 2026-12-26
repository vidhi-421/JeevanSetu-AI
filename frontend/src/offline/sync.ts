import { backendApi, loadSession, ApiError } from "@/lib/api";
import { listDrafts, readDraft, updateDraft, type DraftRecord } from "./drafts";

let running = false;

/**
 * Submit pending drafts. The draft id is sent as the Idempotency-Key, so retries after a
 * dropped response never create duplicate incidents on the backend.
 */
export async function syncDrafts(onSubmitted?: (draft: DraftRecord, backendId: string) => void) {
  if (running || !navigator.onLine) return;
  const session = loadSession();
  if (!session?.backend || session.role !== "CITIZEN") return;
  running = true;
  try {
    for (const draft of await listDrafts()) {
      if (draft.status === "SUBMITTED" || draft.status === "SYNCING") continue;
      await updateDraft(draft.id, { status: "SYNCING" });
      try {
        const p = await readDraft(draft);
        const res = await backendApi.createIncident(
          {
            title: p.title, description: p.description, language: ["en", "hi", "ta"].includes(p.language) ? p.language : "en",
            category: p.category, people_affected: p.peopleAffected, people_trapped: p.peopleTrapped,
            injuries_reported: p.injuries, vulnerable_groups: p.vulnerable, latitude: p.lat, longitude: p.lng,
            location_description: p.area, contact_phone: p.contactPhone || undefined,
          },
          draft.id,
        );
        await updateDraft(draft.id, { status: "SUBMITTED", backendId: res.id, lastError: undefined });
        onSubmitted?.(draft, res.id);
      } catch (e) {
        const msg = e instanceof ApiError ? e.message : "Unknown error";
        await updateDraft(draft.id, { status: e instanceof ApiError && e.status === 0 ? "WAITING" : "FAILED", attempts: draft.attempts + 1, lastError: msg });
      }
    }
  } finally {
    running = false;
  }
}
