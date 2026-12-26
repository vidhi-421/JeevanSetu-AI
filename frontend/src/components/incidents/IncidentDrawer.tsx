import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, FileAudio, FileImage, FileText, MapPin, Pencil, ShieldAlert, Truck, Users, XCircle, Workflow } from "lucide-react";
import { Badge, Button, Drawer, MissionBadge, SeverityBadge, Textarea, DemoBadge } from "@/components/ui";
import { FloodMap } from "@/components/map/FloodMap";
import { useStore, useRegionData } from "@/data/store";
import { fmtTime, titleCase } from "@/lib/utils";
import { AssignTeamDialog } from "./AssignTeamDialog";
import { IncidentFormDialog } from "./IncidentFormDialog";

export function IncidentDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data, actions, region } = useStore();
  const { teams } = useRegionData();
  const navigate = useNavigate();
  const inc = data.incidents.find((i) => i.id === id);
  const [assign, setAssign] = useState(false);
  const [edit, setEdit] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  if (!inc) return null;
  const mission = data.missions.find((m) => m.id === inc.missionId);
  const team = data.teams.find((t) => t.id === inc.assignedTeamId);
  const dups = data.fusion.filter((f) => f.incidentIds.includes(inc.id));
  const awaitingConfirm = mission?.status === "COMPLETED" && inc.status !== "RESOLVED";
  const evIcon = { text: FileText, image: FileImage, voice: FileAudio } as const;

  return (
    <>
      <Drawer
        open={!!inc}
        onOpenChange={(o) => !o && onClose()}
        title={<span className="flex items-center gap-2">{inc.id} — {inc.area} <SeverityBadge severity={inc.severity} /></span>}
        subtitle={`${titleCase(inc.status)} · reported ${fmtTime(inc.reportedAt)} via ${inc.source.replace("-", " ")}`}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setEdit(true)}><Pencil className="size-4" />Edit</Button>
            {inc.verification === "PENDING" && (
              <>
                <Button variant="outlineDanger" size="sm" onClick={() => setRejecting(true)}><XCircle className="size-4" />Reject</Button>
                <Button variant="secondary" size="sm" onClick={() => actions.verifyIncident(inc.id)}><CheckCircle2 className="size-4" />Verify</Button>
              </>
            )}
            {awaitingConfirm && <Button size="sm" onClick={() => actions.confirmResolution(inc.id)}><CheckCircle2 className="size-4" />Confirm resolution</Button>}
            {!inc.missionId && !["REJECTED", "RESOLVED", "MERGED"].includes(inc.status) && (
              <Button size="sm" onClick={() => setAssign(true)}><Truck className="size-4" />Assign Team</Button>
            )}
          </>
        }
      >
        <div className="space-y-5 p-5">
          <div className="flex flex-wrap gap-2">
            {inc.simulated ? <DemoBadge>Simulated record</DemoBadge> : <Badge tone="success">Backend-confirmed</Badge>}
            <Badge tone={inc.verification === "VERIFIED" ? "success" : inc.verification === "REJECTED" ? "critical" : "high"}>{titleCase(inc.verification)}</Badge>
            <Badge tone="neutral">{titleCase(inc.category)}</Badge>
            {inc.mergedInto && <Badge tone="info">Merged into {inc.mergedInto}</Badge>}
          </div>
          {rejecting && (
            <div className="rounded-[10px] border border-red-200 bg-red-50 p-3 space-y-2">
              <label htmlFor="rej" className="text-sm font-medium">Reason for rejection</label>
              <Textarea id="rej" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-16" />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="secondary" onClick={() => setRejecting(false)}>Cancel</Button>
                <Button size="sm" variant="danger" disabled={reason.trim().length < 3} onClick={() => { actions.rejectIncident(inc.id, reason.trim()); setRejecting(false); }}>Confirm rejection</Button>
              </div>
            </div>
          )}
          <section>
            <h3 className="font-heading text-sm font-semibold mb-1">{inc.title}</h3>
            <p className="text-sm text-muted">Original report ({inc.language.toUpperCase()}): “{inc.description}”</p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-4">
              {[
                ["Affected", inc.peopleAffected ?? "Unknown"],
                ["Trapped", inc.peopleTrapped ?? "Unknown"],
                ["Injuries", inc.injuries === null ? "Unknown" : inc.injuries ? "Yes" : "No"],
                ["Vulnerable", inc.vulnerable.join(", ") || "None reported"],
              ].map(([k, v]) => (
                <div key={k as string} className="rounded-md bg-canvas px-2.5 py-2"><dt className="text-[11px] text-muted">{k}</dt><dd className="font-medium tabular">{v}</dd></div>
              ))}
            </dl>
          </section>
          <section>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold mb-2"><MapPin className="size-4" />Location</h3>
            <FloodMap center={[inc.lat, inc.lng]} zoom={15} regionId={inc.regionId} incidents={[inc]} teams={team ? [team] : []} selectedId={inc.id} showLayerPanel={false} showLegend={false} cluster={false}
              route={team ? { from: [team.lat, team.lng], to: [inc.lat, inc.lng], label: team.name } : null} className="h-48 border border-line" />
            <p className="mt-1 text-xs text-muted">{inc.lat.toFixed(5)}, {inc.lng.toFixed(5)} · {region.city}</p>
          </section>
          <section>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold mb-2"><ShieldAlert className="size-4" />Priority explanation <span className="font-normal text-muted">(decision support — score {inc.priority.score}/100)</span></h3>
            <ul className="space-y-1.5">
              {inc.priority.factors.map((f) => (
                <li key={f.key + f.label} className="flex items-center gap-3 text-[13px]">
                  <span className="w-44 truncate">{f.label}</span>
                  <span className="h-1.5 flex-1 rounded-full bg-canvas"><span className="block h-full rounded-full bg-ocean-700" style={{ width: `${(f.points / 35) * 100}%` }} /></span>
                  <span className="w-8 text-right tabular text-muted">+{f.points}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">Uncertainty {(inc.priority.uncertainty * 100).toFixed(0)}% · AI review: {titleCase(inc.aiReview)}{inc.overrideReason ? ` · Override: ${inc.overrideReason}` : ""}</p>
          </section>
          <section>
            <h3 className="text-sm font-semibold mb-2">Evidence ({inc.evidence.length})</h3>
            <ul className="space-y-1.5">
              {inc.evidence.map((e) => {
                const Icon = evIcon[e.type];
                return (
                  <li key={e.id} className="flex items-center gap-2.5 rounded-md border border-line px-3 py-2 text-[13px]">
                    <Icon className="size-4 text-ocean-700" />
                    <span className="flex-1">{e.label}</span>
                    <Badge tone={e.verified ? "success" : "neutral"}>{e.verified ? "Verified" : "Unverified"}</Badge>
                  </li>
                );
              })}
            </ul>
            <Button variant="link" size="sm" className="mt-1" onClick={() => navigate(`/admin/image-analysis?incident=${inc.id}`)}>Analyze image evidence →</Button>
          </section>
          {dups.length > 0 && (
            <section>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold mb-2"><Workflow className="size-4" />Potential duplicates</h3>
              {dups.map((f) => (
                <button key={f.id} type="button" onClick={() => navigate(`/admin/fusion?open=${f.id}`)} className="w-full rounded-md border border-line px-3 py-2 text-left text-[13px] hover:bg-canvas">
                  {f.incidentIds.filter((x) => x !== inc.id).join(", ")} · score {(f.score * 100).toFixed(0)}% · {titleCase(f.status)}
                </button>
              ))}
            </section>
          )}
          <section>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold mb-2"><Users className="size-4" />Rescue assignment</h3>
            {mission && team ? (
              <div className="rounded-md border border-line p-3 text-[13px]">
                <div className="flex items-center justify-between"><strong>{team.name}</strong><MissionBadge status={mission.status} /></div>
                <div className="text-muted mt-1">{team.personnel} personnel · {team.equipment.join(", ")}</div>
                {mission.outcome && <div className="mt-1 text-success">Outcome: {mission.outcome.rescued} rescued — {mission.outcome.notes}</div>}
                {awaitingConfirm && <div className="mt-1 text-warning">Team reported completion — awaiting command confirmation.</div>}
              </div>
            ) : (
              <p className="text-sm text-muted">{inc.verification === "VERIFIED" ? "Not yet assigned." : "Verification required before dispatch."}</p>
            )}
          </section>
          <section>
            <h3 className="text-sm font-semibold mb-2">Audit history</h3>
            <ol className="relative border-l border-line pl-4 space-y-3">
              {[...inc.timeline].reverse().map((tl, k) => (
                <li key={k} className="text-[13px]">
                  <span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full border-2 border-white bg-ocean-700" />
                  <div>{tl.label}</div>
                  <div className="text-[11px] text-muted">{fmtTime(tl.at)} · {tl.by}</div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </Drawer>
      <AssignTeamDialog open={assign} onOpenChange={setAssign} incidentId={inc.id} teams={teams} />
      <IncidentFormDialog open={edit} onOpenChange={setEdit} incident={inc} />
    </>
  );
}
