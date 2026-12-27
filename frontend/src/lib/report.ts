import { LANGUAGES } from "@/i18n/languages";
import { backendApi, ApiError, loadSession } from "./api";
import { saveDraft, updateDraft, type DraftPayload } from "@/offline/drafts";
import type { NewIncidentInput } from "@/data/store";

export type SubmitState = "SUBMITTED" | "SAVED_OFFLINE" | "WAITING" | "FAILED" | "LOCAL_DEMO";
export interface SubmitResult {
  state: SubmitState;
  incidentId?: string;
  backendId?: string;
  message: string;
}

const BACKEND_LANGS = new Set(LANGUAGES.map((l) => l.code));

/**
 * Single reporting service used by the report form, chatbot and voice assistant.
 * "SUBMITTED" is returned only after the backend confirms receipt.
 */
export async function submitReport(
  payload: DraftPayload & { source: NewIncidentInput["source"]; regionId: string; hasImage?: boolean; hasVoice?: boolean },
  createLocal: (input: NewIncidentInput) => string,
): Promise<SubmitResult> {
  const session = loadSession();
  const local = (backendId?: string) =>
    createLocal({
      regionId: payload.regionId, title: payload.title, description: payload.description, language: payload.language, area: payload.area,
      lat: payload.lat, lng: payload.lng, category: payload.category as NewIncidentInput["category"], peopleAffected: payload.peopleAffected,
      peopleTrapped: payload.peopleTrapped, injuries: payload.injuries, vulnerable: payload.vulnerable, source: payload.source,
      reporterId: session?.userId, backendId, hasImage: payload.hasImage, hasVoice: payload.hasVoice, simulated: !backendId,
    });

  if (!session?.backend) {
    const id = local();
    return { state: "LOCAL_DEMO", incidentId: id, message: "Recorded in the local demonstration dataset only. Backend is not connected, so this report has NOT reached any responder." };
  }
  if (!navigator.onLine) {
    await saveDraft(payload, "SAVED_OFFLINE");
    return { state: "SAVED_OFFLINE", message: "Saved offline on this device (encrypted). It will be sent when you reconnect. It has not reached responders yet." };
  }
  const draft = await saveDraft(payload, "SYNCING");
  try {
    const res = await backendApi.createIncident(
      {
        title: payload.title, description: payload.description, language: BACKEND_LANGS.has(payload.language) ? payload.language : "en",
        category: payload.category, people_affected: payload.peopleAffected, people_trapped: payload.peopleTrapped,
        injuries_reported: payload.injuries, vulnerable_groups: payload.vulnerable, latitude: payload.lat, longitude: payload.lng,
        location_description: payload.area, contact_phone: payload.contactPhone || undefined,
      },
      draft.id,
    );
    const id = local(res.id);
    await updateDraft(draft.id, { status: "SUBMITTED", backendId: res.id, localIncidentId: id });
    return { state: "SUBMITTED", incidentId: id, backendId: res.id, message: `Backend confirmed receipt (reference ${res.id.slice(0, 8)}). Awaiting human review — dispatch is not yet confirmed.` };
  } catch (e) {
    if (e instanceof ApiError && e.status === 0) {
      await updateDraft(draft.id, { status: "WAITING", lastError: e.message });
      return { state: "WAITING", message: "The server could not be reached. Your report is saved (encrypted) and will retry automatically." };
    }
    await updateDraft(draft.id, { status: "FAILED", lastError: (e as Error).message });
    return { state: "FAILED", message: `Submission failed: ${(e as Error).message}. Your draft is kept in Offline Drafts.` };
  }
}
