import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PanelRightClose, PanelRightOpen, Plus } from "lucide-react";
import { Badge, Button, Card, PageHeader, SearchInput, Segmented, SeverityBadge } from "@/components/ui";
import { FloodMap } from "@/components/map/FloodMap";
import { LocationSelector } from "@/components/layout/LocationSelector";
import { IncidentDrawer } from "@/components/incidents/IncidentDrawer";
import { IncidentFormDialog } from "@/components/incidents/IncidentFormDialog";
import { useRegionData, useStore } from "@/data/store";
import { sortByPriority } from "@/components/operations/PriorityList";
import { cn, fmtDistance, haversineM, timeAgo } from "@/lib/utils";
import type { Severity } from "@/data/types";

export default function LiveMap() {
  const { region, regionId } = useStore();
  const { active, teams, shelters } = useRegionData();
  const [params] = useSearchParams();
  const [sev, setSev] = useState<"ALL" | Severity>("ALL");
  const [q, setQ] = useState("");
  const [panel, setPanel] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<string | null>(null);
  const [flyTo, setFlyTo] = useState<[number, number] | null>(null);
  const [pickMode, setPickMode] = useState(false);
  const [newPos, setNewPos] = useState<[number, number] | null>(null);

  useEffect(() => {
    const area = params.get("area");
    if (area) {
      const hit = active.find((i) => i.area === area);
      if (hit) { setFlyTo([hit.lat, hit.lng]); setQ(area); }
    }
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => active.filter((i) => (sev === "ALL" || i.severity === sev) && (!q || `${i.id} ${i.title} ${i.area}`.toLowerCase().includes(q.toLowerCase()))).sort(sortByPriority), [active, sev, q]);
  const sel = active.find((i) => i.id === selected);
  const nearest = sel ? teams.filter((t) => !t.missionId).map((t) => ({ t, d: haversineM([t.lat, t.lng], [sel.lat, sel.lng]) })).sort((a, b) => a.d - b.d)[0] : null;
  const route = sel && (sel.assignedTeamId ? teams.find((t) => t.id === sel.assignedTeamId) : nearest?.t);

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        title="Live Intelligence Map"
        subtitle={`${region.city}, ${region.state} · OpenStreetMap base layer · incident markers and flood zones are simulated`}
        actions={
          <>
            <LocationSelector onPlace={(p) => setFlyTo([p.lat, p.lng])} />
            <Button variant={pickMode ? "danger" : "primary"} onClick={() => setPickMode((p) => !p)}><Plus className="size-4" />{pickMode ? "Click map to place…" : "Create from map"}</Button>
          </>
        }
      />
      <Card className="relative overflow-hidden">
        <div className="flex flex-col lg:flex-row">
          <div className="relative flex-1">
            <div className="absolute left-1/2 top-3 z-[600] -translate-x-1/2">
              <Segmented size="sm" value={sev} onChange={setSev} className="glass shadow-card" options={(["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((s) => ({ value: s, label: s === "ALL" ? "All" : s[0] + s.slice(1).toLowerCase() }))} />
            </div>
            <FloodMap
              center={region.center}
              zoom={region.zoom}
              regionId={regionId}
              incidents={list}
              teams={teams}
              shelters={shelters}
              selectedId={selected}
              onSelectIncident={(id) => { setSelected(id); setPanel(true); }}
              onPick={pickMode ? (a, b) => { setNewPos([a, b]); setPickMode(false); } : undefined}
              flyTo={flyTo}
              route={route && sel ? { from: [route.lat, route.lng], to: [sel.lat, sel.lng], label: route.name } : null}
              className={cn("h-[calc(100dvh-230px)] min-h-[460px]", pickMode && "cursor-crosshair")}
            />
            <button type="button" onClick={() => setPanel((p) => !p)} className="absolute right-14 top-3 z-[600] hidden lg:grid size-8 place-items-center rounded-lg border border-line bg-white shadow-card" aria-label={panel ? "Collapse incident panel" : "Expand incident panel"}>
              {panel ? <PanelRightClose className="size-4" /> : <PanelRightOpen className="size-4" />}
            </button>
          </div>
          {panel && (
            <aside className="flex w-full flex-col border-t border-line lg:w-[360px] lg:border-l lg:border-t-0 max-h-[calc(100dvh-230px)]">
              <div className="space-y-2 border-b border-line p-3">
                <SearchInput value={q} onChange={setQ} placeholder="Filter incidents on map" />
                <div className="text-xs text-muted">{list.length} active incidents shown</div>
              </div>
              {sel && (
                <div className="border-b border-line bg-accent-50/60 p-3 text-[13px]">
                  <div className="flex items-center justify-between"><strong>{sel.id} — {sel.area}</strong><SeverityBadge severity={sel.severity} /></div>
                  <p className="mt-1">{sel.title}</p>
                  {route && <p className="mt-1 text-xs text-muted">{sel.assignedTeamId ? "Assigned" : "Nearest available"}: {route.name} · {fmtDistance(haversineM([route.lat, route.lng], [sel.lat, sel.lng]))} straight-line. Road routing provider not connected — route safety unverified.</p>}
                  <div className="mt-2 flex gap-2"><Button size="xs" onClick={() => setDrawer(sel.id)}>Open details</Button><Button size="xs" variant="secondary" onClick={() => setFlyTo([sel.lat, sel.lng])}>Zoom to</Button></div>
                </div>
              )}
              <ul className="flex-1 overflow-y-auto scrollbar-thin">
                {list.map((i) => (
                  <li key={i.id}>
                    <button type="button" onClick={() => { setSelected(i.id); setFlyTo([i.lat, i.lng]); }} className={cn("flex w-full items-start gap-2 border-b border-line/70 px-3 py-2.5 text-left hover:bg-canvas", selected === i.id && "bg-accent-50")}>
                      <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", i.severity === "CRITICAL" ? "bg-critical" : i.severity === "HIGH" ? "bg-warning" : i.severity === "MEDIUM" ? "bg-yellow-500" : "bg-ocean-700")} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-medium">{i.id} · {i.area}</span>
                        <span className="block truncate text-xs text-muted">{i.title}</span>
                      </span>
                      <span className="text-[11px] text-muted whitespace-nowrap">{timeAgo(i.reportedAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="border-t border-line p-2 text-[11px] text-muted"><Badge tone="demo">Simulated</Badge> Teams: {teams.length} · Shelters: {shelters.length}</div>
            </aside>
          )}
        </div>
      </Card>
      <IncidentDrawer id={drawer} onClose={() => setDrawer(null)} />
      <IncidentFormDialog open={!!newPos} onOpenChange={(o) => !o && setNewPos(null)} initialPos={newPos} onCreated={(id) => { setSelected(id); setDrawer(id); }} />
    </div>
  );
}
