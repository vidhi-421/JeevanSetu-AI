import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createSeed, ACTIVE_STATUSES } from "./seed";
import { DEFAULT_REGION, regionById } from "./regions";
import { scorePriority } from "@/lib/priority";
import type {
  AppData, AppNotification, Incident, IncidentCategory, IncidentSource, Mission, MissionStatus, Role, Settings, Severity,
} from "./types";

const STORAGE_KEY = "jeevansetu.demo-data.v3";
const REGION_KEY = "jeevansetu.region";

export interface NewIncidentInput {
  regionId: string;
  title: string;
  description: string;
  language: string;
  area: string;
  lat: number;
  lng: number;
  category: IncidentCategory;
  peopleAffected: number | null;
  peopleTrapped: number | null;
  injuries: boolean | null;
  vulnerable: string[];
  source: IncidentSource;
  reporterId?: string;
  backendId?: string;
  hasImage?: boolean;
  hasVoice?: boolean;
  simulated?: boolean;
}

type Result = { ok: true; id?: string } | { ok: false; error: string };

function load(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      if (parsed.version === 3) return parsed;
    }
  } catch {
    /* fall through to a fresh seed */
  }
  return createSeed();
}

const now = () => new Date().toISOString();
let idc = 0;
const uid = (p: string) => `${p}-${Date.now().toString(36)}${(idc++).toString(36)}`;

const MISSION_TO_INCIDENT: Partial<Record<MissionStatus, Incident["status"]>> = {
  ASSIGNED: "ASSIGNED",
  EN_ROUTE: "EN_ROUTE",
  ON_SCENE: "ON_SCENE",
};

function useStoreValue() {
  const [data, setData] = useState<AppData>(load);
  const [regionId, setRegionIdState] = useState<string>(() => localStorage.getItem(REGION_KEY) ?? DEFAULT_REGION);
  const actor = useRef("Dr. A. Sharma");

  useEffect(() => {
    const t = setTimeout(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(data)), 250);
    return () => clearTimeout(t);
  }, [data]);

  const setRegionId = useCallback((id: string) => {
    localStorage.setItem(REGION_KEY, id);
    setRegionIdState(id);
  }, []);

  /** Apply a mutation to a cloned draft; keeps every workflow atomic across collections. */
  const mutate = useCallback((fn: (d: AppData) => void) => {
    setData((prev) => {
      const draft = structuredClone(prev);
      fn(draft);
      return draft;
    });
  }, []);

  const audit = (d: AppData, action: string, entity: string, detail?: string) =>
    d.audit.unshift({ id: uid("AU"), at: now(), actor: actor.current, action, entity, detail });
  const notify = (d: AppData, n: Omit<AppNotification, "id" | "at" | "read">) =>
    d.notifications.unshift({ ...n, id: uid("N"), at: now(), read: false });

  const actions = useMemo(
    () => ({
      setActor(name: string) {
        actor.current = name;
      },
      createIncident(input: NewIncidentInput): string {
        let newId = "";
        mutate((d) => {
          const p = scorePriority(input);
          newId = `JS-${d.seq++}`;
          const at = now();
          const inc: Incident = {
            id: newId, regionId: input.regionId, title: input.title, description: input.description, language: input.language,
            area: input.area, lat: input.lat, lng: input.lng, severity: p.severity, category: input.category,
            peopleAffected: input.peopleAffected, peopleTrapped: input.peopleTrapped, injuries: input.injuries,
            vulnerable: input.vulnerable, reportedAt: at, verification: "PENDING", status: "REPORTED", source: input.source,
            evidence: [
              { id: `${newId}-t`, type: "text", label: "Original report text", detail: input.description, verified: false },
              ...(input.hasImage ? [{ id: `${newId}-i`, type: "image" as const, label: "Attached photo", verified: false }] : []),
              ...(input.hasVoice ? [{ id: `${newId}-v`, type: "voice" as const, label: "Voice description", verified: false }] : []),
            ],
            priority: { score: p.score, factors: p.factors, uncertainty: p.uncertainty, recommendation: `Recommended ${p.severity.toLowerCase()} priority` },
            aiReview: "PENDING",
            timeline: [{ at, label: input.backendId ? "Report confirmed by backend" : `Report created via ${input.source}`, by: input.reporterId ? "Citizen" : actor.current }],
            reporterId: input.reporterId, backendId: input.backendId, simulated: input.simulated ?? !input.backendId,
          };
          d.incidents.unshift(inc);
          notify(d, { category: "incident", title: `New ${p.severity.toLowerCase()} incident ${newId}`, body: `${inc.title} — ${inc.area}`, link: `/admin/incidents?open=${newId}`, audience: "ADMIN" });
          if (input.reporterId) notify(d, { category: "incident", title: "Report received", body: `${newId} is awaiting human review.`, link: `/citizen/reports/${newId}`, audience: "CITIZEN" });
          audit(d, "incident.create", newId, `${input.source}; priority ${p.severity}`);
        });
        return newId;
      },
      updateIncident(id: string, patch: Partial<Incident>) {
        mutate((d) => {
          const inc = d.incidents.find((i) => i.id === id);
          if (!inc) return;
          Object.assign(inc, patch);
          inc.timeline.push({ at: now(), label: "Incident details edited", by: actor.current });
          audit(d, "incident.update", id, Object.keys(patch).join(", "));
        });
      },
      verifyIncident(id: string) {
        mutate((d) => {
          const inc = d.incidents.find((i) => i.id === id);
          if (!inc || inc.verification === "VERIFIED") return;
          inc.verification = "VERIFIED";
          if (inc.status === "REPORTED") inc.status = "VERIFIED";
          inc.timeline.push({ at: now(), label: "Human verification completed", by: actor.current });
          if (inc.reporterId) notify(d, { category: "incident", title: "Report verified", body: `${id} has been verified by the command center.`, link: `/citizen/reports/${id}`, audience: "CITIZEN" });
          audit(d, "incident.verify", id);
        });
      },
      rejectIncident(id: string, reason: string) {
        mutate((d) => {
          const inc = d.incidents.find((i) => i.id === id);
          if (!inc) return;
          inc.verification = "REJECTED";
          inc.status = "REJECTED";
          inc.timeline.push({ at: now(), label: `Rejected: ${reason}`, by: actor.current });
          audit(d, "incident.reject", id, reason);
        });
      },
      reviewAI(id: string, decision: "APPROVED" | "REJECTED" | "OVERRIDDEN", severity?: Severity, reason?: string) {
        mutate((d) => {
          const inc = d.incidents.find((i) => i.id === id);
          if (!inc) return;
          inc.aiReview = decision;
          if (decision === "OVERRIDDEN" && severity) {
            inc.overrideReason = reason;
            inc.timeline.push({ at: now(), label: `Priority overridden ${inc.severity} → ${severity}: ${reason ?? ""}`, by: actor.current });
            inc.severity = severity;
          } else {
            inc.timeline.push({ at: now(), label: `AI recommendation ${decision.toLowerCase()}`, by: actor.current });
          }
          audit(d, `ai.${decision.toLowerCase()}`, id, reason);
        });
      },
      assignTeam(incidentId: string, teamId: string, instructions: string, resourcesToAllocate: { resourceId: string; quantity: number }[]): Result {
        let result: Result = { ok: true };
        mutate((d) => {
          const inc = d.incidents.find((i) => i.id === incidentId);
          const team = d.teams.find((t) => t.id === teamId);
          if (!inc || !team) return void (result = { ok: false, error: "Incident or team not found" });
          if (inc.verification !== "VERIFIED") return void (result = { ok: false, error: "Incident must be human-verified before dispatch" });
          if (team.missionId) return void (result = { ok: false, error: `${team.name} is already on a mission` });
          for (const r of resourcesToAllocate) {
            const res = d.resources.find((x) => x.id === r.resourceId);
            if (!res || r.quantity > res.total - res.allocated) return void (result = { ok: false, error: `Insufficient ${res?.name ?? "resource"} available` });
          }
          const m: Mission = { id: `M-${incidentId.slice(3)}-${Date.now() % 1000}`, incidentId, teamId, status: "ASSIGNED", assignedAt: now(), updatedAt: now(), instructions, resourceRequests: [] };
          d.missions.unshift(m);
          inc.status = "ASSIGNED"; inc.assignedTeamId = teamId; inc.missionId = m.id;
          inc.timeline.push({ at: now(), label: `Assigned to ${team.name}`, by: actor.current });
          team.status = "ASSIGNED"; team.missionId = m.id;
          for (const r of resourcesToAllocate.filter((x) => x.quantity > 0)) {
            const res = d.resources.find((x) => x.id === r.resourceId)!;
            res.allocated += r.quantity;
            d.allocations.unshift({ id: uid("A"), resourceId: res.id, quantity: r.quantity, incidentId, missionId: m.id, teamId, status: "ACTIVE", at: now(), by: actor.current, note: `Dispatch for ${incidentId}` });
          }
          notify(d, { category: "assignment", title: `Mission assigned: ${incidentId}`, body: `${team.name} → ${inc.area}`, link: `/rescue/missions/${m.id}`, audience: "RESCUE_TEAM" });
          notify(d, { category: "assignment", title: `${team.name} assigned`, body: `${incidentId} — ${inc.title}`, link: `/admin/incidents?open=${incidentId}`, audience: "ADMIN" });
          if (inc.reporterId) notify(d, { category: "assignment", title: "Response team assigned", body: `A team has been assigned to ${incidentId}.`, link: `/citizen/reports/${incidentId}`, audience: "CITIZEN" });
          audit(d, "mission.assign", m.id, `${team.name} → ${incidentId}`);
          result = { ok: true, id: m.id };
        });
        return result;
      },
      updateMissionStatus(missionId: string, status: MissionStatus) {
        mutate((d) => {
          const m = d.missions.find((x) => x.id === missionId);
          if (!m || m.status === "COMPLETED") return;
          m.status = status; m.updatedAt = now();
          const team = d.teams.find((t) => t.id === m.teamId);
          const inc = d.incidents.find((i) => i.id === m.incidentId);
          if (team && status !== "CANCELLED") team.status = status === "ASSIGNED" ? "ASSIGNED" : (status as typeof team.status);
          if (status === "CANCELLED" && team) { team.status = "AVAILABLE"; team.missionId = undefined; }
          if (inc && MISSION_TO_INCIDENT[status]) inc.status = MISSION_TO_INCIDENT[status]!;
          if (inc && status === "CANCELLED") { inc.status = "VERIFIED"; inc.assignedTeamId = undefined; inc.missionId = undefined; }
          inc?.timeline.push({ at: now(), label: `Mission ${status.replace("_", " ").toLowerCase()}`, by: team?.name ?? actor.current });
          audit(d, "mission.status", missionId, status);
        });
      },
      completeMission(missionId: string, rescued: number, notes: string, releaseResources: boolean) {
        mutate((d) => {
          const m = d.missions.find((x) => x.id === missionId);
          if (!m) return;
          m.status = "COMPLETED"; m.updatedAt = now(); m.outcome = { rescued, notes, at: now() };
          const team = d.teams.find((t) => t.id === m.teamId);
          if (team) { team.status = "AVAILABLE"; team.missionId = undefined; }
          const inc = d.incidents.find((i) => i.id === m.incidentId);
          inc?.timeline.push({ at: now(), label: `Team reported completion: ${rescued} rescued — awaiting command confirmation`, by: team?.name ?? "" });
          if (releaseResources)
            d.allocations.filter((a) => a.missionId === missionId && a.status === "ACTIVE").forEach((a) => {
              a.status = "RELEASED";
              const r = d.resources.find((x) => x.id === a.resourceId);
              if (r) r.allocated = Math.max(0, r.allocated - a.quantity);
            });
          notify(d, { category: "mission", title: `Mission completed: ${m.incidentId}`, body: `${team?.name} reported ${rescued} people rescued. Confirm resolution.`, link: `/admin/incidents?open=${m.incidentId}`, audience: "ADMIN" });
          audit(d, "mission.complete", missionId, `${rescued} rescued`);
        });
      },
      confirmResolution(incidentId: string) {
        mutate((d) => {
          const inc = d.incidents.find((i) => i.id === incidentId);
          if (!inc) return;
          inc.status = "RESOLVED";
          inc.timeline.push({ at: now(), label: "Resolution confirmed by command center", by: actor.current });
          if (inc.reporterId) notify(d, { category: "mission", title: "Incident resolved", body: `${incidentId} has been marked resolved.`, link: `/citizen/reports/${incidentId}`, audience: "CITIZEN" });
          audit(d, "incident.resolve", incidentId);
        });
      },
      allocateResource(resourceId: string, quantity: number, ctx: { incidentId?: string; missionId?: string; teamId?: string; note?: string }): Result {
        let result: Result = { ok: true };
        mutate((d) => {
          const r = d.resources.find((x) => x.id === resourceId);
          if (!r) return void (result = { ok: false, error: "Resource not found" });
          if (quantity <= 0 || quantity > r.total - r.allocated) return void (result = { ok: false, error: `Only ${r.total - r.allocated} ${r.unit} available` });
          r.allocated += quantity;
          d.allocations.unshift({ id: uid("A"), resourceId, quantity, ...ctx, status: "ACTIVE", at: now(), by: actor.current });
          if (r.total - r.allocated <= r.lowThreshold)
            notify(d, { category: "resource", title: `Low stock: ${r.name}`, body: `${r.total - r.allocated} ${r.unit} remaining at ${r.depot}`, link: "/admin/resources", audience: "ADMIN" });
          audit(d, "resource.allocate", resourceId, `${quantity} ${r.unit}`);
        });
        return result;
      },
      releaseAllocation(id: string) {
        mutate((d) => {
          const a = d.allocations.find((x) => x.id === id);
          if (!a || a.status === "RELEASED") return;
          a.status = "RELEASED";
          const r = d.resources.find((x) => x.id === a.resourceId);
          if (r) r.allocated = Math.max(0, r.allocated - a.quantity);
          audit(d, "resource.release", a.resourceId, `${a.quantity}`);
        });
      },
      restockResource(id: string, add: number) {
        mutate((d) => {
          const r = d.resources.find((x) => x.id === id);
          if (!r || add <= 0) return;
          r.total += add;
          audit(d, "resource.restock", id, `+${add} ${r.unit}`);
        });
      },
      requestResource(missionId: string, item: string, quantity: number, note?: string) {
        mutate((d) => {
          const m = d.missions.find((x) => x.id === missionId);
          if (!m) return;
          m.resourceRequests.unshift({ id: uid("RQ"), item, quantity, note, status: "REQUESTED", at: now() });
          notify(d, { category: "resource", title: `Resource request: ${item} × ${quantity}`, body: `Mission ${missionId}${note ? ` — ${note}` : ""}`, link: "/admin/resources", audience: "ADMIN" });
          audit(d, "resource.request", missionId, `${item} × ${quantity}`);
        });
      },
      resolveRequest(missionId: string, requestId: string, status: "FULFILLED" | "DECLINED") {
        mutate((d) => {
          const rq = d.missions.find((x) => x.id === missionId)?.resourceRequests.find((r) => r.id === requestId);
          if (!rq) return;
          rq.status = status;
          notify(d, { category: "resource", title: `Request ${status.toLowerCase()}`, body: `${rq.item} × ${rq.quantity}`, link: `/rescue/missions/${missionId}`, audience: "RESCUE_TEAM" });
          audit(d, `resource.request_${status.toLowerCase()}`, missionId, rq.item);
        });
      },
      updateShelter(id: string, patch: Partial<AppData["shelters"][number]>) {
        mutate((d) => {
          const s = d.shelters.find((x) => x.id === id);
          if (!s) return;
          Object.assign(s, patch);
          if (s.occupancy >= s.capacity) s.status = "FULL";
          else if (s.status === "FULL") s.status = "OPEN";
          audit(d, "shelter.update", id);
        });
      },
      setTeamStatus(id: string, status: AppData["teams"][number]["status"]) {
        mutate((d) => {
          const t = d.teams.find((x) => x.id === id);
          if (!t || t.missionId) return;
          t.status = status;
          audit(d, "team.availability", id, status);
        });
      },
      reviewFusion(groupId: string, decision: "MERGED" | "REJECTED", primaryId?: string, note?: string) {
        mutate((d) => {
          const g = d.fusion.find((x) => x.id === groupId);
          if (!g || g.status !== "PENDING") return;
          g.status = decision; g.decidedAt = now(); g.decidedBy = actor.current; g.primaryId = primaryId;
          if (decision === "MERGED" && primaryId) {
            g.incidentIds.filter((x) => x !== primaryId).forEach((id) => {
              const inc = d.incidents.find((i) => i.id === id);
              const primary = d.incidents.find((i) => i.id === primaryId);
              if (!inc || !primary) return;
              inc.status = "MERGED"; inc.mergedInto = primaryId;
              inc.timeline.push({ at: now(), label: `Merged into ${primaryId} (evidence preserved)`, by: actor.current });
              // Preserve all original evidence on the primary record.
              primary.evidence.push(...inc.evidence.map((e) => ({ ...e, id: `${e.id}-from-${id}`, label: `${e.label} (from ${id})` })));
              primary.timeline.push({ at: now(), label: `Linked duplicate report ${id}`, by: actor.current });
            });
          }
          audit(d, `fusion.${decision.toLowerCase()}`, groupId, note);
        });
      },
      reviewCall(id: string, linkIncidentId?: string) {
        mutate((d) => {
          const c = d.calls.find((x) => x.id === id);
          if (!c) return;
          c.reviewed = true;
          if (linkIncidentId) c.linkedIncidentId = linkIncidentId;
          if (c.status === "NEEDS_REVIEW") c.status = "COMPLETED";
          audit(d, "call.review", id, linkIncidentId);
        });
      },
      addAnalysis(a: AppData["analyses"][number]) {
        mutate((d) => {
          d.analyses.unshift(a);
          audit(d, "image.analyze", a.id, a.fileName);
        });
      },
      verifyAnalysis(id: string, ok: boolean, incidentId?: string) {
        mutate((d) => {
          const a = d.analyses.find((x) => x.id === id);
          if (!a) return;
          a.verified = ok;
          if (incidentId) {
            a.incidentId = incidentId;
            const inc = d.incidents.find((i) => i.id === incidentId);
            inc?.evidence.push({ id: `${incidentId}-${id}`, type: "image", label: `Image analysis ${a.fileName} (sample)`, verified: ok });
            inc?.timeline.push({ at: now(), label: "Image evidence linked", by: actor.current });
          }
          audit(d, "image.review", id, ok ? "confirmed" : "rejected");
        });
      },
      markRead(id: string) {
        mutate((d) => {
          const n = d.notifications.find((x) => x.id === id);
          if (n) n.read = true;
        });
      },
      markAllRead(audience: Role) {
        mutate((d) => d.notifications.forEach((n) => (n.audience === audience || n.audience === "ALL") && (n.read = true)));
      },
      updateSettings(patch: Partial<Settings>) {
        mutate((d) => {
          d.settings = { ...d.settings, ...patch };
          audit(d, "settings.update", "settings", Object.keys(patch).join(", "));
        });
      },
      resetDemo() {
        localStorage.removeItem(STORAGE_KEY);
        setData(createSeed());
      },
    }),
    [mutate],
  );

  const region = regionById(regionId);
  return { data, actions, regionId, region, setRegionId };
}

type Store = ReturnType<typeof useStoreValue>;
const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const value = useStoreValue();
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}

/** Region-scoped selectors so every page derives numbers from the same records. */
export function useRegionData() {
  const { data, regionId } = useStore();
  return useMemo(() => {
    const incidents = data.incidents.filter((i) => i.regionId === regionId);
    const teams = data.teams.filter((t) => t.regionId === regionId);
    const teamIds = new Set(teams.map((t) => t.id));
    const missions = data.missions.filter((m) => teamIds.has(m.teamId));
    const resources = data.resources.filter((r) => r.regionId === regionId);
    const resIds = new Set(resources.map((r) => r.id));
    const active = incidents.filter((i) => ACTIVE_STATUSES.includes(i.status));
    return {
      incidents,
      active,
      teams,
      missions,
      resources,
      allocations: data.allocations.filter((a) => resIds.has(a.resourceId)),
      shelters: data.shelters.filter((s) => s.regionId === regionId),
      calls: data.calls.filter((c) => c.regionId === regionId),
      fusion: data.fusion.filter((f) => f.regionId === regionId),
      kpi: {
        active: active.length,
        critical: active.filter((i) => i.severity === "CRITICAL").length,
        availableTeams: teams.filter((t) => t.status === "AVAILABLE").length,
        deployedTeams: teams.filter((t) => t.missionId).length,
        standbyTeams: teams.filter((t) => t.status === "STANDBY").length,
        rescued: missions.reduce((s, m) => s + (m.outcome?.rescued ?? 0), 0),
        rescuedToday: missions.filter((m) => m.outcome && Date.now() - +new Date(m.outcome.at) < 86400000).reduce((s, m) => s + (m.outcome?.rescued ?? 0), 0),
        lastHour: incidents.filter((i) => Date.now() - +new Date(i.reportedAt) < 3600000).length,
      },
    };
  }, [data, regionId]);
}
