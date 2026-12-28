import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, PackagePlus, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, Dialog, Field, Input, InventoryBar, PageHeader, SearchInput, Select, Stat, TabsContent, TabsList, TabsRoot, Textarea } from "@/components/ui";
import { useRegionData, useStore } from "@/data/store";
import { cn, fmtNum, fmtTime, titleCase } from "@/lib/utils";
import type { Resource, Shelter } from "@/data/types";

export default function Resources() {
  const [params, setParams] = useSearchParams();
  const { data, actions } = useStore();
  const { resources, allocations, shelters, missions, active } = useRegionData();
  const [tab, setTab] = useState(params.get("tab") ?? "inventory");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [allocFor, setAllocFor] = useState<Resource | null>(null);
  const [restock, setRestock] = useState<Resource | null>(null);
  const [detail, setDetail] = useState<string | null>(params.get("open"));
  const [shelterEdit, setShelterEdit] = useState<Shelter | null>(null);
  const [form, setForm] = useState({ qty: "", incidentId: "", note: "" });
  const [stockAdd, setStockAdd] = useState("");

  const list = resources.filter((r) => (cat === "all" || r.category === cat) && (!q || `${r.name} ${r.depot}`.toLowerCase().includes(q.toLowerCase())));
  const requests = useMemo(() => missions.flatMap((m) => m.resourceRequests.map((r) => ({ ...r, missionId: m.id, incidentId: m.incidentId, team: data.teams.find((t) => t.id === m.teamId)?.name }))), [missions, data.teams]);
  const shortages = resources.filter((r) => r.total - r.allocated <= r.lowThreshold);
  const detailRes = resources.find((r) => r.id === detail);

  const allocate = () => {
    if (!allocFor) return;
    const inc = data.incidents.find((i) => i.id === form.incidentId);
    const res = actions.allocateResource(allocFor.id, +form.qty, { incidentId: inc?.id, missionId: inc?.missionId, teamId: inc?.assignedTeamId, note: form.note });
    if (res.ok) {
      toast.success(`Allocated ${form.qty} ${allocFor.unit} of ${allocFor.name}`);
      setAllocFor(null);
      setForm({ qty: "", incidentId: "", note: "" });
    } else toast.error(res.error);
  };
  const avail = allocFor ? allocFor.total - allocFor.allocated : 0;
  const overAlloc = +form.qty > avail;

  return (
    <div className="mx-auto max-w-[1440px]">
      <PageHeader title="Resource Management" subtitle="Inventory, allocations and relief shelters. Changes synchronise with the dashboard and mission records." />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Resource lines" value={resources.length} />
        <Stat label="Active allocations" value={allocations.filter((a) => a.status === "ACTIVE").length} />
        <Stat label="Shortage alerts" value={shortages.length} tone={shortages.length ? "critical" : undefined} />
        <Stat label="Shelter capacity used" value={`${fmtNum(shelters.reduce((s, x) => s + x.occupancy, 0))} / ${fmtNum(shelters.reduce((s, x) => s + x.capacity, 0))}`} />
      </div>
      <Card>
        <TabsRoot value={tab} onValueChange={(v) => { setTab(v); setParams(v === "inventory" ? {} : { tab: v }); }}>
          <TabsList className="px-3" tabs={[{ value: "inventory", label: "Inventory", count: resources.length }, { value: "history", label: "Allocation history", count: allocations.length }, { value: "requests", label: "Team requests", count: requests.filter((r) => r.status === "REQUESTED").length }, { value: "shelters", label: "Relief shelters", count: shelters.length }]} />
          <TabsContent value="inventory" className="p-3">
            <div className="mb-3 flex flex-wrap gap-2">
              <SearchInput value={q} onChange={setQ} placeholder="Search resource or depot" className="w-full sm:w-64" />
              <Select value={cat} onChange={(e) => setCat(e.target.value)} className="h-9 w-44" aria-label="Category"><option value="all">All categories</option>{["BOATS", "MEDICAL", "FOOD", "WATER", "SAFETY", "EQUIPMENT"].map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}</Select>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {list.map((r) => {
                const free = r.total - r.allocated;
                const low = free <= r.lowThreshold;
                return (
                  <div key={r.id} className={cn("rounded-[12px] border bg-white p-4", low ? "border-red-200" : "border-line", detail === r.id && "ring-2 ring-accent")}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <button type="button" className="font-heading font-semibold hover:underline" onClick={() => setDetail(r.id)}>{r.name}</button>
                        <div className="text-xs text-muted">{r.depot}</div>
                      </div>
                      {low ? <Badge tone="critical"><AlertTriangle className="size-3" />Low stock</Badge> : <Badge tone="neutral">{titleCase(r.category)}</Badge>}
                    </div>
                    <div className="mt-3 grid grid-cols-3 text-center text-[12px]">
                      <div><div className="font-heading text-lg tabular">{fmtNum(r.total)}</div><div className="text-muted">Total</div></div>
                      <div><div className="font-heading text-lg tabular">{fmtNum(r.allocated)}</div><div className="text-muted">Allocated</div></div>
                      <div><div className={cn("font-heading text-lg tabular", low && "text-critical")}>{fmtNum(free)}</div><div className="text-muted">Available</div></div>
                    </div>
                    <InventoryBar used={r.allocated} total={r.total} className="mt-3" />
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" onClick={() => setAllocFor(r)} disabled={free <= 0}>Allocate</Button>
                      <Button size="sm" variant="secondary" onClick={() => setRestock(r)}><PackagePlus className="size-4" />Restock</Button>
                      <Button size="sm" variant="ghost" onClick={() => { setDetail(r.id); setTab("history"); }}>History</Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </TabsContent>
          <TabsContent value="history" className="overflow-x-auto">
            {detailRes && <div className="flex items-center gap-2 px-4 py-2 text-[13px]">Filtered: <strong>{detailRes.name}</strong> <Button size="xs" variant="ghost" onClick={() => setDetail(null)}>Show all</Button></div>}
            <table className="w-full min-w-[760px] text-[13px]">
              <thead className="bg-[#F7FAFA] text-left text-[12px] text-muted"><tr>{["When", "Resource", "Qty", "Linked to", "By", "Status", ""].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {allocations.filter((a) => !detail || a.resourceId === detail).map((a) => {
                  const r = resources.find((x) => x.id === a.resourceId);
                  return (
                    <tr key={a.id} className="border-t border-line">
                      <td className="px-3 py-2 text-muted whitespace-nowrap">{fmtTime(a.at)}</td>
                      <td className="px-3 py-2">{r?.name}</td>
                      <td className="px-3 py-2 tabular">{fmtNum(a.quantity)} {r?.unit}</td>
                      <td className="px-3 py-2">{a.incidentId ?? a.missionId ?? "General"}{a.note ? <span className="text-muted"> · {a.note}</span> : null}</td>
                      <td className="px-3 py-2">{a.by}</td>
                      <td className="px-3 py-2"><Badge tone={a.status === "ACTIVE" ? "info" : "neutral"}>{titleCase(a.status)}</Badge></td>
                      <td className="px-3 py-2 text-right">{a.status === "ACTIVE" && <Button size="xs" variant="secondary" onClick={() => { actions.releaseAllocation(a.id); toast.success("Allocation released to inventory"); }}><Undo2 className="size-3.5" />Release</Button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TabsContent>
          <TabsContent value="requests" className="p-3">
            {requests.length === 0 ? <p className="py-8 text-center text-sm text-muted">No resource requests from rescue teams yet.</p> : (
              <ul className="space-y-2">
                {requests.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-[10px] border border-line p-3 text-[13px]">
                    <div className="flex-1"><strong>{r.item} × {r.quantity}</strong><div className="text-muted">{r.team} · mission {r.missionId} · {fmtTime(r.at)}{r.note ? ` · ${r.note}` : ""}</div></div>
                    <Badge tone={r.status === "REQUESTED" ? "high" : r.status === "FULFILLED" ? "success" : "neutral"}>{titleCase(r.status)}</Badge>
                    {r.status === "REQUESTED" && (
                      <>
                        <Button size="xs" variant="secondary" onClick={() => actions.resolveRequest(r.missionId, r.id, "DECLINED")}>Decline</Button>
                        <Button size="xs" onClick={() => actions.resolveRequest(r.missionId, r.id, "FULFILLED")}>Mark fulfilled</Button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
          <TabsContent value="shelters" className="p-3">
            <div className="grid gap-3 md:grid-cols-2">
              {shelters.map((s) => (
                <div key={s.id} className="rounded-[12px] border border-line p-4">
                  <div className="flex items-start justify-between">
                    <div><div className="font-heading font-semibold">{s.name}</div><div className="text-xs text-muted">{s.area} · {s.facilities.join(", ")}</div></div>
                    <div className="flex gap-1"><Badge tone={s.status === "OPEN" ? "success" : s.status === "FULL" ? "critical" : "neutral"}>{s.status}</Badge>{s.verified ? <Badge tone="info">Verified</Badge> : <Badge tone="neutral">Unverified</Badge>}</div>
                  </div>
                  <div className="mt-3 flex items-center gap-3 text-[13px]"><InventoryBar used={s.occupancy} total={s.capacity} /><span className="tabular whitespace-nowrap">{s.occupancy}/{s.capacity}</span></div>
                  <Button size="sm" variant="secondary" className="mt-3" onClick={() => setShelterEdit(s)}>Update occupancy</Button>
                </div>
              ))}
            </div>
          </TabsContent>
        </TabsRoot>
      </Card>

      <Dialog open={!!allocFor} onOpenChange={(o) => !o && setAllocFor(null)} title={`Allocate ${allocFor?.name ?? ""}`} description={`${avail} ${allocFor?.unit ?? ""} available at ${allocFor?.depot ?? ""}`}
        footer={<><Button variant="secondary" onClick={() => setAllocFor(null)}>Cancel</Button><Button disabled={!form.qty || +form.qty <= 0 || overAlloc} onClick={allocate}>Allocate</Button></>}>
        <div className="space-y-3">
          <Field label="Quantity" htmlFor="al-q" error={overAlloc ? `Cannot exceed ${avail} available` : undefined} required><Input id="al-q" inputMode="numeric" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value.replace(/\D/g, "") })} aria-invalid={overAlloc} /></Field>
          <Field label="Link to incident (optional)" htmlFor="al-i"><Select id="al-i" value={form.incidentId} onChange={(e) => setForm({ ...form, incidentId: e.target.value })}><option value="">General deployment</option>{active.map((i) => <option key={i.id} value={i.id}>{i.id} — {i.area}</option>)}</Select></Field>
          <Field label="Note" htmlFor="al-n"><Textarea id="al-n" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="min-h-16" /></Field>
        </div>
      </Dialog>
      <Dialog open={!!restock} onOpenChange={(o) => !o && setRestock(null)} title={`Restock ${restock?.name ?? ""}`} size="sm"
        footer={<><Button variant="secondary" onClick={() => setRestock(null)}>Cancel</Button><Button disabled={!stockAdd || +stockAdd <= 0} onClick={() => { actions.restockResource(restock!.id, +stockAdd); toast.success("Inventory updated"); setRestock(null); setStockAdd(""); }}>Add stock</Button></>}>
        <Field label={`Quantity to add (${restock?.unit ?? ""})`} htmlFor="rs-q"><Input id="rs-q" inputMode="numeric" value={stockAdd} onChange={(e) => setStockAdd(e.target.value.replace(/\D/g, ""))} /></Field>
      </Dialog>
      <ShelterDialog shelter={shelterEdit} onClose={() => setShelterEdit(null)} />
    </div>
  );
}

function ShelterDialog({ shelter, onClose }: { shelter: Shelter | null; onClose: () => void }) {
  const { actions } = useStore();
  const [occ, setOcc] = useState("");
  const [verified, setVerified] = useState(false);
  const [status, setStatus] = useState<Shelter["status"]>("OPEN");
  const key = shelter?.id;
  useEffect(() => { if (shelter) { setOcc(String(shelter.occupancy)); setVerified(shelter.verified); setStatus(shelter.status); } }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!shelter) return null;
  const over = +occ > shelter.capacity;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={shelter.name} description={`Capacity ${shelter.capacity}`} size="sm"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={over || occ === ""} onClick={() => { actions.updateShelter(shelter.id, { occupancy: +occ, verified, status: +occ >= shelter.capacity ? "FULL" : status }); toast.success("Shelter updated"); onClose(); }}>Save</Button></>}>
      <div className="space-y-3">
        <Field label="Current occupancy" htmlFor="sh-o" error={over ? "Exceeds capacity" : undefined}><Input id="sh-o" inputMode="numeric" value={occ} onChange={(e) => setOcc(e.target.value.replace(/\D/g, ""))} /></Field>
        <Field label="Status" htmlFor="sh-s"><Select id="sh-s" value={status} onChange={(e) => setStatus(e.target.value as Shelter["status"])}><option value="OPEN">Open</option><option value="FULL">Full</option><option value="CLOSED">Closed</option></Select></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} className="accent-[#1D444E]" /> Details verified by administrator</label>
      </div>
    </Dialog>
  );
}
