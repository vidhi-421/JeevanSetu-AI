import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Check, GitMerge, ScanSearch, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardHeader, DemoBadge, PageHeader, SeverityBadge, Stat, TabsList, TabsRoot, Textarea } from "@/components/ui";
import { FloodMap } from "@/components/map/FloodMap";
import { IncidentDrawer } from "@/components/incidents/IncidentDrawer";
import { useRegionData, useStore } from "@/data/store";
import { cn, fmtTime, titleCase } from "@/lib/utils";

export default function Fusion() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { data, actions } = useStore();
  const { fusion } = useRegionData();
  const [tab, setTab] = useState("PENDING");
  const [sel, setSel] = useState<string | null>(params.get("open"));
  const [primary, setPrimary] = useState<string>("");
  const [note, setNote] = useState("");
  const [drawer, setDrawer] = useState<string | null>(null);
  const list = fusion.filter((f) => (tab === "PENDING" ? f.status === "PENDING" : f.status !== "PENDING"));
  const group = fusion.find((f) => f.id === sel) ?? list[0];
  const incs = group ? group.incidentIds.map((id) => data.incidents.find((i) => i.id === id)!).filter(Boolean) : [];
  const chosen = primary && group?.incidentIds.includes(primary) ? primary : group?.incidentIds[0] ?? "";
  const reviewHistory = data.audit.filter((a) => a.action.startsWith("fusion."));

  const decide = (d: "MERGED" | "REJECTED") => {
    if (!group) return;
    actions.reviewFusion(group.id, d, d === "MERGED" ? chosen : undefined, note);
    toast.success(d === "MERGED" ? `Merged into ${chosen} — original evidence preserved` : "Marked as distinct incidents");
    setNote("");
    setSel(null);
  };
  const metric = (label: string, value: string, pct: number) => (
    <div>
      <div className="flex justify-between text-xs"><span className="text-muted">{label}</span><span className="tabular font-medium">{value}</span></div>
      <div className="mt-1 h-1.5 rounded-full bg-canvas"><div className="h-full rounded-full bg-ocean-700" style={{ width: `${pct}%` }} /></div>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1440px]">
      <PageHeader title="Incident Fusion" subtitle="Correlate duplicate reports of the same emergency. Merges always require human approval; original evidence is never deleted." eyebrow={<DemoBadge>Simulated similarity scores</DemoBadge>}
        actions={<Button variant="secondary" onClick={() => navigate("/admin/image-analysis")}><ScanSearch className="size-4" />Image analysis</Button>} />
      <div className="mb-4 grid grid-cols-3 gap-3">
        <Stat label="Pending review" value={fusion.filter((f) => f.status === "PENDING").length} tone="warning" />
        <Stat label="Merged" value={fusion.filter((f) => f.status === "MERGED").length} />
        <Stat label="Kept distinct" value={fusion.filter((f) => f.status === "REJECTED").length} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
        <Card>
          <TabsRoot value={tab} onValueChange={setTab}><TabsList className="px-3" tabs={[{ value: "PENDING", label: "Pending" }, { value: "DONE", label: "Reviewed" }]} /></TabsRoot>
          <ul className="max-h-[640px] overflow-y-auto scrollbar-thin">
            {list.length === 0 && <li className="p-6 text-center text-sm text-muted">Nothing here.</li>}
            {list.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => { setSel(f.id); setPrimary(""); }} className={cn("w-full border-b border-line/70 px-3 py-3 text-left hover:bg-canvas", group?.id === f.id && "bg-accent-50")}>
                  <div className="flex items-center justify-between text-[13px]"><strong>{f.incidentIds.join(" ↔ ")}</strong><span className="tabular font-semibold text-ocean-700">{Math.round(f.score * 100)}%</span></div>
                  <div className="mt-0.5 line-clamp-2 text-xs text-muted">{f.explanation}</div>
                  {f.status !== "PENDING" && <Badge tone={f.status === "MERGED" ? "info" : "neutral"} className="mt-1">{f.status === "MERGED" ? `Merged into ${f.primaryId}` : "Kept distinct"}</Badge>}
                </button>
              </li>
            ))}
          </ul>
        </Card>
        {group ? (
          <div className="space-y-4">
            <Card>
              <CardHeader title={`Group ${group.id}`} subtitle={group.explanation} action={<Badge tone={group.status === "PENDING" ? "high" : "neutral"}>{titleCase(group.status)}</Badge>} />
              <div className="grid gap-4 px-4 pb-4 lg:grid-cols-[1fr_280px]">
                <div className="grid gap-3 md:grid-cols-2">
                  {incs.map((i) => (
                    <label key={i.id} className={cn("block cursor-pointer rounded-[12px] border p-3 text-[13px]", chosen === i.id && group.status === "PENDING" ? "border-ocean-700 ring-2 ring-accent/30" : "border-line")}>
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 font-semibold">
                          {group.status === "PENDING" && <input type="radio" name="primary" checked={chosen === i.id} onChange={() => setPrimary(i.id)} className="accent-[#1D444E]" aria-label={`Keep ${i.id} as primary`} />}
                          {i.id}
                        </span>
                        <SeverityBadge severity={i.severity} />
                      </div>
                      <div className="mt-1 text-muted">{fmtTime(i.reportedAt)} · {i.source}</div>
                      <p className="mt-2">“{i.description}”</p>
                      <div className="mt-2 flex flex-wrap gap-1">{i.evidence.map((e) => <Badge key={e.id} tone="neutral">{e.type}: {e.label}</Badge>)}</div>
                      <div className="mt-2 text-xs text-muted">{i.lat.toFixed(5)}, {i.lng.toFixed(5)} · {i.peopleAffected ?? "?"} affected · {titleCase(i.status)}</div>
                      <Button size="xs" variant="link" onClick={(e) => { e.preventDefault(); setDrawer(i.id); }}>Open full record</Button>
                    </label>
                  ))}
                </div>
                <div className="space-y-3">
                  {metric("Text similarity", `${Math.round(group.textSimilarity * 100)}%`, group.textSimilarity * 100)}
                  {metric("Geographic proximity", `${group.distanceM} m`, Math.max(0, 100 - group.distanceM / 10))}
                  {metric("Time difference", `${group.timeDiffMin} min`, Math.max(0, 100 - group.timeDiffMin))}
                  {metric("Combined score", `${Math.round(group.score * 100)}%`, group.score * 100)}
                  <p className="text-[11.5px] text-muted">AI explanation: weighted 45% text overlap, 35% proximity, 20% recency. Sample method — not a trained model.</p>
                  {incs.length > 0 && <FloodMap center={[incs[0].lat, incs[0].lng]} zoom={16} regionId={incs[0].regionId} incidents={incs} cluster={false} showLayerPanel={false} showLegend={false} labelIds={incs.map((i) => i.id)} className="h-40 border border-line" />}
                </div>
              </div>
              <div className="border-t border-line px-4 py-3">
                <h3 className="mb-2 text-sm font-semibold">Relationship</h3>
                <div className="flex flex-wrap items-center gap-2 text-[13px]">
                  {incs.map((i, k) => (
                    <span key={i.id} className="contents">
                      {k > 0 && <span className="flex items-center gap-1 text-muted"><span className="h-px w-8 bg-accent" />{Math.round(group.score * 100)}%<span className="h-px w-8 bg-accent" /></span>}
                      <span className={cn("rounded-full border px-3 py-1", i.id === (group.primaryId ?? chosen) ? "border-ocean-700 bg-accent-50 font-semibold" : "border-line")}>{i.id}</span>
                    </span>
                  ))}
                </div>
              </div>
              {group.status === "PENDING" ? (
                <div className="flex flex-col gap-2 border-t border-line bg-canvas/60 px-4 py-3 md:flex-row md:items-end">
                  <div className="flex-1"><label htmlFor="fz-note" className="text-xs text-muted">Review note</label><Textarea id="fz-note" value={note} onChange={(e) => setNote(e.target.value)} className="min-h-12" placeholder="Reason for decision" /></div>
                  <Button variant="secondary" onClick={() => decide("REJECTED")}><X className="size-4" />Reject merge</Button>
                  <Button onClick={() => decide("MERGED")}><GitMerge className="size-4" />Approve merge into {chosen}</Button>
                </div>
              ) : (
                <div className="flex items-center gap-2 border-t border-line px-4 py-3 text-[13px] text-muted"><Check className="size-4 text-success" />Decided by {group.decidedBy} · {group.decidedAt && fmtTime(group.decidedAt)}</div>
              )}
            </Card>
            <Card>
              <CardHeader title="Review history & audit trail" />
              <ul className="px-4 pb-4 text-[13px]">
                {reviewHistory.length === 0 && <li className="text-muted">No fusion decisions recorded yet.</li>}
                {reviewHistory.map((a) => <li key={a.id} className="border-b border-line/70 py-2"><strong>{a.action}</strong> · {a.entity} · {a.actor} · <span className="text-muted">{fmtTime(a.at)}</span>{a.detail ? ` — ${a.detail}` : ""}</li>)}
              </ul>
            </Card>
          </div>
        ) : <Card className="p-10 text-center text-muted">Select a group to compare.</Card>}
      </div>
      <IncidentDrawer id={drawer} onClose={() => setDrawer(null)} />
    </div>
  );
}
