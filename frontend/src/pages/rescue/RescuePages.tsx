import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ClipboardList, MapPin, Package, Send } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, MissionBadge, PageHeader, Select, SeverityBadge, Stat, Textarea } from "@/components/ui";
import { FloodMap } from "@/components/map/FloodMap";
import { CompleteMissionDialog } from "@/components/operations/CompleteMissionDialog";
import { useRegionData, useStore } from "@/data/store";
import type { MissionStatus, Team } from "@/data/types";
import { fmtDistance, fmtTime, haversineM, titleCase } from "@/lib/utils";

const TEAM_KEY = "jeevansetu.rescue-team";

/** Demo: the rescue lead picks which fictional team they represent. */
export function useMyTeam() {
  const { teams } = useRegionData();
  const [id, setId] = useState(() => localStorage.getItem(TEAM_KEY) ?? "");
  const team = teams.find((t) => t.id === id) ?? teams.find((t) => t.missionId) ?? teams[0];
  return { team, teams, setTeam: (v: string) => { localStorage.setItem(TEAM_KEY, v); setId(v); } };
}

function TeamPicker({ team, teams, setTeam }: { team?: Team; teams: Team[]; setTeam: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">Acting as</span>
      <Select value={team?.id ?? ""} onChange={(e) => setTeam(e.target.value)} className="h-9 w-56">{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
    </label>
  );
}

const NEXT: Record<string, MissionStatus | undefined> = { ASSIGNED: "EN_ROUTE", EN_ROUTE: "ON_SCENE" };

function MissionCard({ missionId }: { missionId: string }) {
  const { data, actions } = useStore();
  const m = data.missions.find((x) => x.id === missionId)!;
  const inc = data.incidents.find((i) => i.id === m.incidentId);
  const team = data.teams.find((t) => t.id === m.teamId);
  const [complete, setComplete] = useState<string | null>(null);
  if (!inc) return null;
  const next = NEXT[m.status];
  return (
    <div className="rounded-[12px] border border-line bg-white p-4 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <div><Link to={`/rescue/missions/${m.id}`} className="font-heading font-semibold hover:underline">{inc.id} — {inc.area}</Link><div className="text-sm">{inc.title}</div></div>
        <div className="flex flex-col items-end gap-1"><SeverityBadge severity={inc.severity} /><MissionBadge status={m.status} /></div>
      </div>
      <div className="mt-2 text-xs text-muted">{inc.peopleTrapped ?? "?"} trapped · {inc.peopleAffected ?? "?"} affected · {team ? fmtDistance(haversineM([team.lat, team.lng], [inc.lat, inc.lng])) : ""} straight-line</div>
      <div className="mt-3 flex flex-wrap gap-2">
        {next && <Button size="sm" onClick={() => { actions.updateMissionStatus(m.id, next); toast.success(`Status: ${titleCase(next)}`); }}>Mark {titleCase(next)}</Button>}
        {m.status === "ON_SCENE" && <Button size="sm" onClick={() => setComplete(m.id)}>Report outcome</Button>}
        <Link to={`/rescue/missions/${m.id}`}><Button size="sm" variant="secondary">Details & route</Button></Link>
      </div>
      <CompleteMissionDialog missionId={complete} onClose={() => setComplete(null)} />
    </div>
  );
}

export function RescueDashboard() {
  const { data, actions } = useStore();
  const { team, teams, setTeam } = useMyTeam();
  const mine = data.missions.filter((m) => m.teamId === team?.id);
  const active = mine.filter((m) => !["COMPLETED", "CANCELLED"].includes(m.status));
  if (!team) return <Card><EmptyState title="No teams in this region" description="Switch the location selector to a region with demo data." /></Card>;
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Rescue Dashboard" subtitle={`${team.name} · ${team.agency} · fictional demonstration team`} actions={<TeamPicker team={team} teams={teams} setTeam={setTeam} />} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Active missions" value={active.length} tone={active.length ? "warning" : undefined} />
        <Stat label="Completed" value={mine.filter((m) => m.status === "COMPLETED").length} />
        <Stat label="People rescued" value={mine.reduce((s, m) => s + (m.outcome?.rescued ?? 0), 0)} tone="success" />
        <Stat label="Personnel" value={team.personnel} hint={team.equipment.join(", ")} />
      </div>
      <div className="grid gap-4 md:grid-cols-[1.3fr_1fr]">
        <div className="space-y-3">
          <h2 className="font-heading font-semibold">Assigned missions</h2>
          {active.length === 0 ? <Card><EmptyState icon={<ClipboardList className="size-5" />} title="No active missions" description="New assignments from the command center appear here and in notifications." /></Card> : active.map((m) => <MissionCard key={m.id} missionId={m.id} />)}
        </div>
        <Card>
          <CardHeader title="Availability" subtitle="Visible to the command center" />
          <div className="flex flex-wrap gap-2 px-4 pb-4">
            <MissionBadge status={team.status} />
            {!team.missionId ? (["AVAILABLE", "STANDBY"] as const).map((s) => <Button key={s} size="sm" variant={team.status === s ? "primary" : "secondary"} onClick={() => actions.setTeamStatus(team.id, s)}>{titleCase(s)}</Button>) : <p className="text-xs text-muted">Availability is managed by mission status while on a mission.</p>}
          </div>
          <div className="border-t border-line px-4 py-3 text-sm"><div className="text-muted text-xs">Equipment</div>{team.equipment.join(", ")}</div>
        </Card>
      </div>
    </div>
  );
}

export function Missions() {
  const { data } = useStore();
  const { team, teams, setTeam } = useMyTeam();
  const active = data.missions.filter((m) => m.teamId === team?.id && !["COMPLETED", "CANCELLED"].includes(m.status));
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Assigned Missions" actions={<TeamPicker team={team} teams={teams} setTeam={setTeam} />} />
      <div className="space-y-3">{active.length === 0 ? <Card><EmptyState title="No active missions" /></Card> : active.map((m) => <MissionCard key={m.id} missionId={m.id} />)}</div>
    </div>
  );
}

export function MissionDetail() {
  const { id } = useParams();
  const { data, actions } = useStore();
  const m = data.missions.find((x) => x.id === id);
  const inc = m && data.incidents.find((i) => i.id === m.incidentId);
  const team = m && data.teams.find((t) => t.id === m.teamId);
  const [item, setItem] = useState("Life jackets");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [complete, setComplete] = useState<string | null>(null);
  if (!m || !inc || !team) return <Card><EmptyState title="Mission not found" action={<Link to="/rescue/missions"><Button>Back</Button></Link>} /></Card>;
  const next = NEXT[m.status];
  const allocs = data.allocations.filter((a) => a.missionId === m.id && a.status === "ACTIVE");
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title={`Mission ${m.id}`} subtitle={`${inc.id} — ${inc.title}`} eyebrow={<div className="flex gap-2"><MissionBadge status={m.status} /><SeverityBadge severity={inc.severity} /></div>}
        actions={<>{next && <Button onClick={() => actions.updateMissionStatus(m.id, next)}>Mark {titleCase(next)}</Button>}{m.status === "ON_SCENE" && <Button onClick={() => setComplete(m.id)}>Report outcome</Button>}</>} />
      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card className="overflow-hidden">
          <FloodMap center={[inc.lat, inc.lng]} zoom={14} regionId={inc.regionId} incidents={[inc]} teams={[team]} cluster={false} route={{ from: [team.lat, team.lng], to: [inc.lat, inc.lng], label: team.name }} className="h-[420px]" />
          <div className="flex items-start gap-2 p-3 text-xs text-muted"><MapPin className="size-4 shrink-0" />Route shown is a straight line ({fmtDistance(haversineM([team.lat, team.lng], [inc.lat, inc.lng]))}). Road routing is not connected — do not treat it as a verified safe route. <a className="text-ocean-700 underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/directions?route=${team.lat},${team.lng};${inc.lat},${inc.lng}`}>Open in OpenStreetMap ↗</a></div>
        </Card>
        <div className="space-y-4">
          <Card className="p-4 text-sm space-y-2">
            <h2 className="font-heading font-semibold">Incident details</h2>
            <p>{inc.description}</p>
            <dl className="grid grid-cols-2 gap-2">
              <div><dt className="text-xs text-muted">Trapped</dt><dd>{inc.peopleTrapped ?? "Unknown"}</dd></div>
              <div><dt className="text-xs text-muted">Affected</dt><dd>{inc.peopleAffected ?? "Unknown"}</dd></div>
              <div><dt className="text-xs text-muted">Injuries</dt><dd>{inc.injuries === null ? "Unknown" : inc.injuries ? "Yes" : "No"}</dd></div>
              <div><dt className="text-xs text-muted">Vulnerable</dt><dd>{inc.vulnerable.join(", ") || "None reported"}</dd></div>
            </dl>
            {m.instructions && <p className="rounded-md bg-accent-50 p-2"><strong>Instructions:</strong> {m.instructions}</p>}
            <div><div className="text-xs text-muted">Allocated to mission</div>{allocs.length ? allocs.map((a) => <Badge key={a.id} tone="info" className="mr-1">{data.resources.find((r) => r.id === a.resourceId)?.name} × {a.quantity}</Badge>) : "None"}</div>
          </Card>
          <Card className="p-4 space-y-3">
            <h2 className="font-heading font-semibold flex items-center gap-2"><Package className="size-4" />Request resources</h2>
            <div className="grid grid-cols-[1fr_90px] gap-2">
              <Field label="Item" htmlFor="rq-i"><Select id="rq-i" value={item} onChange={(e) => setItem(e.target.value)}>{["Life jackets", "Rescue boat", "Medical kit", "Drinking water (L)", "Food packs", "Stretcher", "Ambulance"].map((x) => <option key={x}>{x}</option>)}</Select></Field>
              <Field label="Qty" htmlFor="rq-q"><Input id="rq-q" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))} /></Field>
            </div>
            <Field label="Note" htmlFor="rq-n"><Textarea id="rq-n" value={note} onChange={(e) => setNote(e.target.value)} className="min-h-14" /></Field>
            <Button disabled={!qty || +qty <= 0} onClick={() => { actions.requestResource(m.id, item, +qty, note); toast.success("Request sent to command center"); setQty(""); setNote(""); }}><Send className="size-4" />Send request</Button>
            <ul className="space-y-1 text-[13px]">{m.resourceRequests.map((r) => <li key={r.id} className="flex justify-between rounded-md bg-canvas px-2 py-1"><span>{r.item} × {r.quantity}</span><Badge tone={r.status === "REQUESTED" ? "high" : r.status === "FULFILLED" ? "success" : "neutral"}>{titleCase(r.status)}</Badge></li>)}</ul>
          </Card>
        </div>
      </div>
      <CompleteMissionDialog missionId={complete} onClose={() => setComplete(null)} />
    </div>
  );
}

export function RescueMap() {
  const { region, regionId } = useStore();
  const { active, teams, shelters } = useRegionData();
  const { team } = useMyTeam();
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader title="Geographical Map" subtitle={`Active incidents, teams and shelters in ${region.city}. Markers are simulated.`} />
      <Card className="overflow-hidden"><FloodMap center={team ? [team.lat, team.lng] : region.center} zoom={13} regionId={regionId} incidents={active} teams={teams} shelters={shelters} className="h-[calc(100dvh-220px)] min-h-[460px]" /></Card>
    </div>
  );
}

export function Requests() {
  const { data } = useStore();
  const { team, teams, setTeam } = useMyTeam();
  const reqs = useMemo(() => data.missions.filter((m) => m.teamId === team?.id).flatMap((m) => m.resourceRequests.map((r) => ({ ...r, mission: m.id }))), [data.missions, team?.id]);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Resource Requests" subtitle="Create requests from a mission's detail page." actions={<TeamPicker team={team} teams={teams} setTeam={setTeam} />} />
      {reqs.length === 0 ? <Card><EmptyState title="No requests yet" /></Card> : (
        <ul className="space-y-2">{reqs.map((r) => <li key={r.id} className="flex items-center justify-between rounded-[12px] border border-line bg-white p-3 text-sm"><span><strong>{r.item} × {r.quantity}</strong><span className="block text-xs text-muted">Mission {r.mission} · {fmtTime(r.at)}</span></span><Badge tone={r.status === "REQUESTED" ? "high" : r.status === "FULFILLED" ? "success" : "neutral"}>{titleCase(r.status)}</Badge></li>)}</ul>
      )}
    </div>
  );
}

export function History() {
  const { data } = useStore();
  const { team, teams, setTeam } = useMyTeam();
  const done = data.missions.filter((m) => m.teamId === team?.id && m.status === "COMPLETED").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Mission History" actions={<TeamPicker team={team} teams={teams} setTeam={setTeam} />} />
      {done.length === 0 ? <Card><EmptyState title="No completed missions" /></Card> : (
        <ul className="space-y-2">{done.map((m) => { const inc = data.incidents.find((i) => i.id === m.incidentId); return <li key={m.id} className="rounded-[12px] border border-line bg-white p-3 text-sm"><div className="flex justify-between"><strong>{m.incidentId} — {inc?.area}</strong><span className="text-success">{m.outcome?.rescued ?? 0} rescued</span></div><div className="text-xs text-muted">{fmtTime(m.updatedAt)} · {m.outcome?.notes} · incident {titleCase(inc?.status ?? "")}</div></li>; })}</ul>
      )}
    </div>
  );
}
