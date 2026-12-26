import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { createColumnHelper, flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type SortingState } from "@tanstack/react-table";
import { ArrowUpDown, Download, FileAudio, FileImage, FileText, Plus, ScanSearch } from "lucide-react";
import { Badge, Button, Card, PageHeader, Pagination, SearchInput, Select, SeverityBadge, TabsList, TabsRoot, MissionBadge, Input } from "@/components/ui";
import { IncidentDrawer } from "@/components/incidents/IncidentDrawer";
import { IncidentFormDialog } from "@/components/incidents/IncidentFormDialog";
import { AssignTeamDialog } from "@/components/incidents/AssignTeamDialog";
import { useRegionData, useStore } from "@/data/store";
import { ACTIVE_STATUSES } from "@/data/seed";
import type { Incident } from "@/data/types";
import { downloadFile, fmtTime, timeAgo, titleCase, toCsv } from "@/lib/utils";

const col = createColumnHelper<Incident>();
const SEV_RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

export default function Incidents() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { data } = useStore();
  const { incidents, teams } = useRegionData();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState(params.get("status") === "active" ? "active" : "all");
  const [severity, setSeverity] = useState(params.get("severity") ?? "all");
  const [verification, setVerification] = useState("all");
  const [area, setArea] = useState("all");
  const [from, setFrom] = useState("");
  const [sorting, setSorting] = useState<SortingState>([{ id: "reported", desc: true }]);
  const [openId, setOpenId] = useState<string | null>(params.get("open"));
  const [assignId, setAssignId] = useState<string | null>(null);
  const [creating, setCreating] = useState(params.get("create") === "1");

  useEffect(() => {
    const o = params.get("open");
    if (o) setOpenId(o);
  }, [params]);

  const areas = useMemo(() => [...new Set(incidents.map((i) => i.area))].sort(), [incidents]);
  const filtered = useMemo(
    () =>
      incidents.filter((i) => {
        if (tab === "active" && !ACTIVE_STATUSES.includes(i.status)) return false;
        if (tab === "pending" && i.verification !== "PENDING") return false;
        if (tab === "resolved" && i.status !== "RESOLVED") return false;
        if (tab === "closed" && !["REJECTED", "MERGED"].includes(i.status)) return false;
        if (severity !== "all" && i.severity !== severity) return false;
        if (verification !== "all" && i.verification !== verification) return false;
        if (area !== "all" && i.area !== area) return false;
        if (from && i.reportedAt < new Date(from).toISOString()) return false;
        if (q && !`${i.id} ${i.title} ${i.area} ${i.description}`.toLowerCase().includes(q.toLowerCase())) return false;
        return true;
      }),
    [incidents, tab, severity, verification, area, from, q],
  );

  const columns = useMemo(
    () => [
      col.accessor("id", { header: "ID", cell: (c) => <span className="font-medium tabular">{c.getValue()}</span> }),
      col.accessor("severity", { header: "Severity", sortingFn: (a, b) => SEV_RANK[a.original.severity] - SEV_RANK[b.original.severity], cell: (c) => <SeverityBadge severity={c.getValue()} /> }),
      col.accessor("title", { header: "Emergency", cell: (c) => <span className="block max-w-[280px] truncate">{c.getValue()}</span> }),
      col.accessor("area", { header: "Location" }),
      col.accessor((r) => r.peopleAffected ?? -1, { id: "affected", header: "Affected", cell: (c) => <span className="tabular">{c.getValue() < 0 ? "—" : c.getValue()}</span> }),
      col.accessor("evidence", {
        header: "Evidence", enableSorting: false,
        cell: (c) => (
          <span className="flex gap-1 text-muted">
            {c.getValue().some((e) => e.type === "text") && <FileText className="size-3.5" aria-label="Text" />}
            {c.getValue().some((e) => e.type === "image") && <FileImage className="size-3.5" aria-label="Image" />}
            {c.getValue().some((e) => e.type === "voice") && <FileAudio className="size-3.5" aria-label="Voice" />}
          </span>
        ),
      }),
      col.accessor("reportedAt", { id: "reported", header: "Reported", cell: (c) => <span title={fmtTime(c.getValue())} className="whitespace-nowrap text-muted">{timeAgo(c.getValue())}</span> }),
      col.accessor("verification", { header: "Verification", cell: (c) => <Badge tone={c.getValue() === "VERIFIED" ? "success" : c.getValue() === "REJECTED" ? "critical" : "high"}>{titleCase(c.getValue())}</Badge> }),
      col.accessor("status", {
        header: "Status",
        cell: (c) => {
          const m = data.missions.find((x) => x.id === c.row.original.missionId);
          return m && m.status !== "COMPLETED" ? <MissionBadge status={m.status} /> : <span className="text-[12.5px]">{titleCase(c.getValue())}</span>;
        },
      }),
      col.display({
        id: "act", header: () => <span className="sr-only">Actions</span>,
        cell: (c) => (
          <div className="flex justify-end gap-1">
            <Button size="xs" variant="ghost" onClick={() => setOpenId(c.row.original.id)}>View</Button>
            {!c.row.original.missionId && ACTIVE_STATUSES.includes(c.row.original.status) && <Button size="xs" variant="secondary" onClick={() => setAssignId(c.row.original.id)}>Assign</Button>}
          </div>
        ),
      }),
    ],
    [data.missions],
  );
  const table = useReactTable({ data: filtered, columns, state: { sorting }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 12 } } });
  const counts = {
    all: incidents.length,
    active: incidents.filter((i) => ACTIVE_STATUSES.includes(i.status)).length,
    pending: incidents.filter((i) => i.verification === "PENDING").length,
    resolved: incidents.filter((i) => i.status === "RESOLVED").length,
    closed: incidents.filter((i) => ["REJECTED", "MERGED"].includes(i.status)).length,
  };

  const exportCsv = () =>
    downloadFile(
      `incidents-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(filtered.map((i) => ({ id: i.id, severity: i.severity, title: i.title, area: i.area, lat: i.lat.toFixed(5), lng: i.lng.toFixed(5), affected: i.peopleAffected ?? "", trapped: i.peopleTrapped ?? "", status: i.status, verification: i.verification, reported_at: i.reportedAt, simulated: i.simulated }))),
    );

  return (
    <div className="mx-auto max-w-[1440px]">
      <PageHeader
        title="Emergency Incidents"
        subtitle="Every report, its evidence, human verification state and rescue assignment."
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate("/admin/image-analysis")}><ScanSearch className="size-4" />Image analysis</Button>
            <Button variant="secondary" onClick={exportCsv}><Download className="size-4" />Export CSV</Button>
            <Button onClick={() => setCreating(true)}><Plus className="size-4" />Create Incident</Button>
          </>
        }
      />
      <Card>
        <TabsRoot value={tab} onValueChange={(v) => { setTab(v); table.setPageIndex(0); }}>
          <TabsList className="px-3" tabs={[{ value: "all", label: "All", count: counts.all }, { value: "active", label: "Active", count: counts.active }, { value: "pending", label: "Pending verification", count: counts.pending }, { value: "resolved", label: "Resolved", count: counts.resolved }, { value: "closed", label: "Rejected / merged", count: counts.closed }]} />
        </TabsRoot>
        <div className="flex flex-wrap items-center gap-2 p-3">
          <SearchInput value={q} onChange={setQ} placeholder="Search ID, description, location" className="w-full sm:w-72" />
          <Select value={severity} onChange={(e) => setSeverity(e.target.value)} className="h-9 w-36" aria-label="Severity"><option value="all">All severities</option>{["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select>
          <Select value={verification} onChange={(e) => setVerification(e.target.value)} className="h-9 w-40" aria-label="Verification"><option value="all">Any verification</option>{["PENDING", "VERIFIED", "REJECTED"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select>
          <Select value={area} onChange={(e) => setArea(e.target.value)} className="h-9 w-44" aria-label="Location"><option value="all">All locations</option>{areas.map((a) => <option key={a}>{a}</option>)}</Select>
          <label className="flex items-center gap-1.5 text-xs text-muted">From <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-40" /></label>
          {(q || severity !== "all" || verification !== "all" || area !== "all" || from) && <Button size="sm" variant="ghost" onClick={() => { setQ(""); setSeverity("all"); setVerification("all"); setArea("all"); setFrom(""); setParams({}); }}>Clear filters</Button>}
        </div>
        <div className="overflow-x-auto scrollbar-thin border-t border-line">
          <table className="w-full min-w-[960px] text-[13px]">
            <thead className="bg-[#F7FAFA] text-left text-[12px] text-muted">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((h) => (
                    <th key={h.id} className="px-3 py-2 font-medium" aria-sort={h.column.getIsSorted() === "asc" ? "ascending" : h.column.getIsSorted() === "desc" ? "descending" : undefined}>
                      {h.column.getCanSort() ? <button type="button" onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 hover:text-ink">{flexRender(h.column.columnDef.header, h.getContext())}<ArrowUpDown className="size-3 opacity-50" /></button> : flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((r) => (
                <tr key={r.id} className="border-t border-line hover:bg-canvas/60 cursor-pointer" onClick={(e) => { if ((e.target as HTMLElement).closest("button")) return; setOpenId(r.original.id); }}>
                  {r.getVisibleCells().map((c) => <td key={c.id} className="px-3 py-2.5">{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}
                </tr>
              ))}
              {!filtered.length && <tr><td colSpan={10} className="py-12 text-center text-muted">No incidents match the current filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={table.getState().pagination.pageIndex} pages={table.getPageCount()} onPage={(p) => table.setPageIndex(p)} total={filtered.length} label="incidents" />
      </Card>
      <IncidentDrawer id={openId} onClose={() => { setOpenId(null); if (params.get("open")) { params.delete("open"); setParams(params); } }} />
      {assignId && <AssignTeamDialog open onOpenChange={(o) => !o && setAssignId(null)} incidentId={assignId} teams={teams} />}
      <IncidentFormDialog open={creating} onOpenChange={setCreating} onCreated={setOpenId} />
    </div>
  );
}
