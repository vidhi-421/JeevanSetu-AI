import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Phone, Users, Wrench, MapPin } from "lucide-react";
import { Badge, Card, CardHeader, Drawer, MissionBadge, PageHeader, Stat, Button } from "@/components/ui";
import { DispatchTable } from "@/components/operations/DispatchTable";
import { CompleteMissionDialog } from "@/components/operations/CompleteMissionDialog";
import { IncidentDrawer } from "@/components/incidents/IncidentDrawer";
import { FloodMap } from "@/components/map/FloodMap";
import { useRegionData, useStore } from "@/data/store";
import { fmtTime } from "@/lib/utils";

export default function Teams() {
  const [params, setParams] = useSearchParams();
  const { data, actions, region, regionId } = useStore();
  const { teams, missions } = useRegionData();
  const [teamId, setTeamId] = useState<string | null>(params.get("open"));
  const [incidentId, setIncidentId] = useState<string | null>(null);
  const [completeId, setCompleteId] = useState<string | null>(null);
  const team = teams.find((t) => t.id === teamId);
  const history = useMemo(() => missions.filter((m) => m.teamId === teamId).sort((a, b) => b.assignedAt.localeCompare(a.assignedAt)), [missions, teamId]);
  const current = history.find((m) => m.status !== "COMPLETED" && m.status !== "CANCELLED");

  return (
    <div className="mx-auto max-w-[1440px]">
      <PageHeader title="Rescue Teams" subtitle={`Team directory, availability and missions for ${region.city}. Team identities are fictional demonstration data.`} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Total teams" value={teams.length} />
        <Stat label="Available" value={teams.filter((t) => t.status === "AVAILABLE").length} tone="success" />
        <Stat label="On mission" value={teams.filter((t) => t.missionId).length} tone="warning" />
        <Stat label="Standby" value={teams.filter((t) => t.status === "STANDBY").length} />
        <Stat label="Personnel" value={teams.reduce((s, t) => s + t.personnel, 0)} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_420px]">
        <Card>
          <CardHeader title="Rescue Operations Dispatch Table" subtitle="Search, sort, expand rows and update mission status" />
          <DispatchTable teams={teams} missions={missions} onOpenTeam={setTeamId} onOpenIncident={setIncidentId} onComplete={setCompleteId} />
        </Card>
        <Card className="overflow-hidden">
          <CardHeader title="Current or last-known locations" />
          <FloodMap center={region.center} zoom={region.zoom - 1} regionId={regionId} teams={teams} incidents={data.incidents.filter((i) => teams.some((t) => t.missionId === i.missionId && i.missionId))} showLegend={false} className="h-[420px] mx-4 mb-4 border border-line" />
        </Card>
      </div>
      <Drawer open={!!team} onOpenChange={(o) => { if (!o) { setTeamId(null); params.delete("open"); setParams(params); } }} title={team?.name ?? ""} subtitle={team ? `${team.agency} · ${team.area}` : ""}>
        {team && (
          <div className="space-y-5 p-5 text-[13px]">
            <div className="flex flex-wrap items-center gap-2"><MissionBadge status={team.status} /><Badge tone="demo">Fictional team</Badge></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center gap-2"><Users className="size-4 text-muted" />{team.personnel} personnel · Lead {team.lead}</div>
              <div className="flex items-center gap-2"><Phone className="size-4 text-muted" />{team.contact}</div>
              <div className="flex items-center gap-2"><Wrench className="size-4 text-muted" />{team.equipment.join(", ")}</div>
              <div className="flex items-center gap-2"><MapPin className="size-4 text-muted" />{team.lat.toFixed(4)}, {team.lng.toFixed(4)}</div>
            </div>
            {!team.missionId && (
              <div className="flex gap-2">
                {(["AVAILABLE", "STANDBY"] as const).map((s) => <Button key={s} size="sm" variant={team.status === s ? "primary" : "secondary"} onClick={() => actions.setTeamStatus(team.id, s)}>{s === "AVAILABLE" ? "Available" : "Standby"}</Button>)}
              </div>
            )}
            <section>
              <h3 className="mb-2 font-semibold">Current mission</h3>
              {current ? (
                <button type="button" onClick={() => setIncidentId(current.incidentId)} className="w-full rounded-md border border-line p-3 text-left hover:bg-canvas">
                  <div className="flex justify-between"><strong>{current.incidentId}</strong><MissionBadge status={current.status} /></div>
                  <div className="text-muted">Assigned {fmtTime(current.assignedAt)}{current.instructions ? ` · ${current.instructions}` : ""}</div>
                </button>
              ) : <p className="text-muted">No active mission.</p>}
            </section>
            <section>
              <h3 className="mb-2 font-semibold">Mission history ({history.length})</h3>
              <ul className="space-y-1.5">
                {history.map((m) => (
                  <li key={m.id} className="flex items-center justify-between rounded-md bg-canvas px-3 py-2">
                    <button type="button" className="hover:underline" onClick={() => setIncidentId(m.incidentId)}>{m.incidentId}</button>
                    <span className="text-muted">{m.outcome ? `${m.outcome.rescued} rescued` : ""}</span>
                    <MissionBadge status={m.status} />
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </Drawer>
      <IncidentDrawer id={incidentId} onClose={() => setIncidentId(null)} />
      <CompleteMissionDialog missionId={completeId} onClose={() => setCompleteId(null)} />
    </div>
  );
}
