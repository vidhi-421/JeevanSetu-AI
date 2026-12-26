import { useMemo, useState } from "react";
import { Check, Pencil, Scale, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, Dialog, Field, PageHeader, Select, SeverityBadge, Stat, TabsContent, TabsList, TabsRoot, Textarea } from "@/components/ui";
import { IncidentDrawer } from "@/components/incidents/IncidentDrawer";
import { useRegionData, useStore } from "@/data/store";
import type { Incident, Severity } from "@/data/types";
import { fmtTime, titleCase } from "@/lib/utils";

export default function ResponsibleAI() {
  const { data, actions } = useStore();
  const { incidents, resources, active } = useRegionData();
  const [tab, setTab] = useState("queue");
  const [override, setOverride] = useState<Incident | null>(null);
  const [sev, setSev] = useState<Severity>("HIGH");
  const [reason, setReason] = useState("");
  const [drawer, setDrawer] = useState<string | null>(null);
  const queue = incidents.filter((i) => i.aiReview === "PENDING" && !["REJECTED", "MERGED"].includes(i.status)).sort((a, b) => b.priority.uncertainty - a.priority.uncertainty);
  const decided = incidents.filter((i) => i.aiReview !== "PENDING");

  const fairness = useMemo(() => {
    const groups = new Map<string, { n: number; score: number; assigned: number }>();
    incidents.forEach((i) => {
      const g = groups.get(i.area) ?? { n: 0, score: 0, assigned: 0 };
      g.n++; g.score += i.priority.score; if (i.missionId) g.assigned++;
      groups.set(i.area, g);
    });
    return [...groups.entries()].map(([area, g]) => ({ area, n: g.n, avg: Math.round(g.score / g.n), dispatchRate: Math.round((g.assigned / g.n) * 100) })).sort((a, b) => a.dispatchRate - b.dispatchRate);
  }, [incidents]);
  const overallRate = Math.round((incidents.filter((i) => i.missionId).length / Math.max(1, incidents.length)) * 100);
  const recs = useMemo(() => {
    const demand = active.filter((i) => !i.missionId).reduce((acc, i) => {
      if (i.category === "PEOPLE_TRAPPED") acc.boats += 1;
      if (i.category === "MEDICAL_EMERGENCY" || i.injuries) acc.medical += 1;
      if (i.category === "SUPPLY_SHORTAGE") acc.food += i.peopleAffected ?? 10;
      return acc;
    }, { boats: 0, medical: 0, food: 0 });
    return resources.map((r) => {
      const need = r.category === "BOATS" ? demand.boats : r.category === "MEDICAL" ? demand.medical : r.category === "FOOD" ? demand.food * 2 : 0;
      const free = r.total - r.allocated;
      return { r, need, free, gap: Math.max(0, need - free) };
    }).filter((x) => x.need > 0);
  }, [active, resources]);
  const auditAi = data.audit.filter((a) => a.action.startsWith("ai.") || a.action.includes("override") || a.action.startsWith("fusion.") || a.action.startsWith("incident.verify") || a.action.startsWith("mission.assign"));

  return (
    <div className="mx-auto max-w-[1440px]">
      <PageHeader title="Responsible AI" subtitle="AI outputs are decision support. Humans approve, reject or override every recommendation before it affects emergency response." />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Awaiting human review" value={queue.length} tone="warning" />
        <Stat label="Approved" value={decided.filter((i) => i.aiReview === "APPROVED").length} tone="success" />
        <Stat label="Overridden" value={decided.filter((i) => i.aiReview === "OVERRIDDEN").length} />
        <Stat label="High uncertainty (>40%)" value={queue.filter((i) => i.priority.uncertainty > 0.4).length} tone="critical" />
      </div>
      <Card>
        <TabsRoot value={tab} onValueChange={setTab}>
          <TabsList className="px-3" tabs={[{ value: "queue", label: "Review queue", count: queue.length }, { value: "fairness", label: "Fairness monitoring" }, { value: "resources", label: "Resource recommendations" }, { value: "audit", label: "Decision history & audit" }, { value: "provenance", label: "Data provenance" }]} />
          <TabsContent value="queue" className="divide-y divide-line">
            {queue.slice(0, 30).map((i) => (
              <div key={i.id} className="grid gap-3 p-4 lg:grid-cols-[1fr_1.2fr_auto]">
                <div>
                  <button type="button" onClick={() => setDrawer(i.id)} className="font-heading font-semibold hover:underline">{i.id} — {i.area}</button>
                  <p className="text-[13px]">{i.title}</p>
                  <div className="mt-1 flex items-center gap-2 text-xs text-muted"><SeverityBadge severity={i.severity} /> score {i.priority.score} · {i.priority.recommendation}</div>
                </div>
                <div className="space-y-1">
                  {i.priority.factors.map((f) => (
                    <div key={f.label} className="flex items-center gap-2 text-[12px]">
                      <span className="w-24 shrink-0 capitalize text-muted">{f.key === "category" ? "urgency" : f.key}</span>
                      <span className="flex-1 truncate">{f.label}</span>
                      <span className="tabular">+{f.points}</span>
                    </div>
                  ))}
                  <div className="flex items-center gap-2 text-[12px]">
                    <span className="w-24 shrink-0 text-muted">uncertainty</span>
                    <span className="h-1.5 flex-1 rounded-full bg-canvas"><span className={`block h-full rounded-full ${i.priority.uncertainty > 0.4 ? "bg-warning" : "bg-ocean-700"}`} style={{ width: `${i.priority.uncertainty * 100}%` }} /></span>
                    <span className="tabular">{Math.round(i.priority.uncertainty * 100)}%</span>
                  </div>
                </div>
                <div className="flex items-start gap-2 lg:flex-col">
                  <Button size="sm" onClick={() => { actions.reviewAI(i.id, "APPROVED"); toast.success(`${i.id}: recommendation approved`); }}><Check className="size-4" />Approve</Button>
                  <Button size="sm" variant="secondary" onClick={() => { setOverride(i); setSev(i.severity); setReason(""); }}><Pencil className="size-4" />Override</Button>
                  <Button size="sm" variant="ghost" onClick={() => { actions.reviewAI(i.id, "REJECTED"); toast(`${i.id}: recommendation rejected`); }}><X className="size-4" />Reject</Button>
                </div>
              </div>
            ))}
            {queue.length === 0 && <p className="p-8 text-center text-sm text-muted">No recommendations awaiting review.</p>}
          </TabsContent>
          <TabsContent value="fairness" className="p-4">
            <p className="mb-3 flex items-center gap-2 text-[13px] text-muted"><Scale className="size-4" />Dispatch rate by locality vs. overall {overallRate}%. Localities far below the overall rate are flagged for human attention — not automatically corrected.</p>
            <table className="w-full text-[13px]">
              <thead className="text-left text-xs text-muted"><tr><th className="py-2">Locality</th><th>Reports</th><th>Avg priority score</th><th>Dispatch rate</th><th /></tr></thead>
              <tbody>{fairness.map((f) => <tr key={f.area} className="border-t border-line"><td className="py-2">{f.area}</td><td className="tabular">{f.n}</td><td className="tabular">{f.avg}</td><td className="tabular">{f.dispatchRate}%</td><td>{f.dispatchRate < overallRate - 20 && <Badge tone="high">Review</Badge>}</td></tr>)}</tbody>
            </table>
          </TabsContent>
          <TabsContent value="resources" className="p-4">
            <p className="mb-3 text-[13px] text-muted">Rule-based estimates of demand from unassigned active incidents. Recommendations only — allocation requires a human decision on the Resources page.</p>
            <ul className="space-y-2">
              {recs.length === 0 && <li className="text-sm text-muted">No outstanding demand detected.</li>}
              {recs.map(({ r, need, free, gap }) => (
                <li key={r.id} className="flex items-center justify-between rounded-[10px] border border-line px-3 py-2 text-[13px]">
                  <span><strong>{r.name}</strong> — estimated need {need} {r.unit}, {free} available</span>
                  {gap > 0 ? <Badge tone="critical">Shortfall {gap}</Badge> : <Badge tone="success">Sufficient</Badge>}
                </li>
              ))}
            </ul>
          </TabsContent>
          <TabsContent value="audit" className="max-h-[560px] overflow-y-auto p-4 scrollbar-thin">
            <ul className="text-[13px]">{auditAi.slice(0, 200).map((a) => <li key={a.id} className="border-b border-line/70 py-2"><strong>{a.action}</strong> · {a.entity} · {a.actor} <span className="text-muted">· {fmtTime(a.at)}</span>{a.detail ? <span className="text-muted"> — {a.detail}</span> : null}</li>)}{auditAi.length === 0 && <li className="text-muted">No decisions recorded yet in this session.</li>}</ul>
          </TabsContent>
          <TabsContent value="provenance" className="p-4 text-[13px] space-y-2">
            {[
              ["Citizen reports", "Submitted via app, chatbot, voice or offline sync. Backend-confirmed reports are flagged; others are simulated."],
              ["Priority score", "Rule-based v1 (services/priority.py, lib/priority.ts). Not a trained model. Unknown fields increase uncertainty."],
              ["Duplicate detection", "Jaccard text overlap + distance + time window. Sample weights; human approval required."],
              ["Call transcripts & image detections", "Simulated / sample outputs. No speech, telephony or vision provider is connected."],
              ["Map base layer", "© OpenStreetMap contributors. Flood zones are simulated overlays."],
            ].map(([k, v]) => <div key={k} className="rounded-[10px] border border-line p-3"><div className="font-semibold">{k}</div><div className="text-muted">{v}</div></div>)}
          </TabsContent>
        </TabsRoot>
      </Card>
      <Dialog open={!!override} onOpenChange={(o) => !o && setOverride(null)} title={`Override priority — ${override?.id ?? ""}`} description={`AI recommended ${override?.severity ?? ""}. Your decision and reason are recorded.`}
        footer={<><Button variant="secondary" onClick={() => setOverride(null)}>Cancel</Button><Button disabled={reason.trim().length < 3} onClick={() => { actions.reviewAI(override!.id, "OVERRIDDEN", sev, reason.trim()); toast.success("Override recorded"); setOverride(null); }}>Save override</Button></>}>
        <div className="space-y-3">
          <Field label="Verified priority" htmlFor="ov-s"><Select id="ov-s" value={sev} onChange={(e) => setSev(e.target.value as Severity)}>{["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select></Field>
          <Field label="Reason" htmlFor="ov-r" required><Textarea id="ov-r" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        </div>
      </Dialog>
      <IncidentDrawer id={drawer} onClose={() => setDrawer(null)} />
    </div>
  );
}
