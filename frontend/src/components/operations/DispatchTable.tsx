import { Fragment, useMemo, useState } from "react";
import { createColumnHelper, flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type SortingState } from "@tanstack/react-table";
import { ArrowUpDown, ChevronDown, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, MissionBadge, Pagination, SearchInput, Select } from "@/components/ui";
import { useStore } from "@/data/store";
import type { Mission, MissionStatus, Team, TeamStatus } from "@/data/types";
import { cn, fmtTime } from "@/lib/utils";

interface Row {
  team: Team;
  mission?: Mission;
  status: MissionStatus | TeamStatus;
}
const col = createColumnHelper<Row>();
const NEXT: Partial<Record<MissionStatus, MissionStatus[]>> = { ASSIGNED: ["EN_ROUTE", "CANCELLED"], EN_ROUTE: ["ON_SCENE", "CANCELLED"], ON_SCENE: ["CANCELLED"] };

export function DispatchTable({ teams, missions, compact, onOpenIncident, onOpenTeam, onComplete }: { teams: Team[]; missions: Mission[]; compact?: boolean; onOpenIncident?: (id: string) => void; onOpenTeam?: (id: string) => void; onComplete?: (missionId: string) => void }) {
  const { actions } = useStore();
  const [sorting, setSorting] = useState<SortingState>([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  const rows = useMemo<Row[]>(() => {
    const byTeamActive = new Map(missions.filter((m) => m.status !== "COMPLETED" && m.status !== "CANCELLED").map((m) => [m.teamId, m]));
    const lastDone = new Map<string, Mission>();
    missions.filter((m) => m.status === "COMPLETED").forEach((m) => { if (!lastDone.has(m.teamId) || lastDone.get(m.teamId)!.updatedAt < m.updatedAt) lastDone.set(m.teamId, m); });
    const r = teams.map((t) => {
      const active = byTeamActive.get(t.id);
      const recentDone = lastDone.get(t.id);
      if (active) return { team: t, mission: active, status: active.status };
      if (compact && recentDone && Date.now() - +new Date(recentDone.updatedAt) < 6 * 3600000) return { team: t, mission: recentDone, status: "COMPLETED" as const };
      return { team: t, status: t.status };
    });
    const order = { ASSIGNED: 0, EN_ROUTE: 1, ON_SCENE: 2, COMPLETED: 3, AVAILABLE: 4, STANDBY: 5, CANCELLED: 6 } as Record<string, number>;
    return r
      .filter((x) => statusFilter === "all" || x.status === statusFilter)
      .filter((x) => !q || `${x.team.name} ${x.team.area} ${x.mission?.incidentId ?? ""}`.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => order[a.status] - order[b.status]);
  }, [teams, missions, compact, q, statusFilter]);

  const columns = useMemo(
    () => [
      col.accessor((r) => r.team.name, { id: "team", header: "Team", cell: (c) => <button type="button" className="font-medium text-left hover:underline" onClick={() => onOpenTeam?.(c.row.original.team.id)}>{c.getValue()}</button> }),
      col.accessor((r) => r.team.area, { id: "location", header: "Current Location" }),
      col.accessor((r) => r.mission?.incidentId ?? "—", {
        id: "incident",
        header: "Assigned Incident",
        cell: (c) => (c.row.original.mission ? <button type="button" className="tabular text-ocean-700 hover:underline" onClick={() => onOpenIncident?.(c.row.original.mission!.incidentId)}>{c.getValue()}</button> : <span className="text-muted">—</span>),
      }),
      col.accessor((r) => r.team.personnel, { id: "personnel", header: "Personnel", cell: (c) => <span className="whitespace-nowrap">{c.getValue()} personnel, {c.row.original.team.equipment[0]}</span> }),
      ...(compact ? [] : [col.accessor((r) => r.team.equipment.join(", "), { id: "equipment", header: "Equipment" })]),
      col.accessor("status", { header: "Mission Status", cell: (c) => <MissionBadge status={c.getValue()} /> }),
      col.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: (c) => {
          const { mission, team } = c.row.original;
          const next = mission ? NEXT[mission.status] ?? [] : [];
          return (
            <Menu>
              <MenuTrigger asChild><button type="button" className="rounded-md p-1 text-muted hover:bg-canvas" aria-label={`Actions for ${team.name}`}><MoreHorizontal className="size-4" /></button></MenuTrigger>
              <MenuContent>
                <MenuLabel>{team.name}</MenuLabel>
                <MenuItem onSelect={() => onOpenTeam?.(team.id)}>Team details</MenuItem>
                {mission && <MenuItem onSelect={() => onOpenIncident?.(mission.incidentId)}>Open incident {mission.incidentId}</MenuItem>}
                {next.length > 0 && <MenuSeparator />}
                {next.map((s) => (
                  <MenuItem key={s} danger={s === "CANCELLED"} onSelect={() => { actions.updateMissionStatus(mission!.id, s); toast.success(`${team.name}: ${s.replace("_", " ").toLowerCase()}`); }}>
                    Mark {s.replace("_", " ").toLowerCase()}
                  </MenuItem>
                ))}
                {mission?.status === "ON_SCENE" && <MenuItem onSelect={() => onComplete?.(mission.id)}>Report completion…</MenuItem>}
                {!mission && (
                  <>
                    <MenuSeparator />
                    <MenuItem onSelect={() => actions.setTeamStatus(team.id, team.status === "STANDBY" ? "AVAILABLE" : "STANDBY")}>Set {team.status === "STANDBY" ? "available" : "standby"}</MenuItem>
                  </>
                )}
              </MenuContent>
            </Menu>
          );
        },
      }),
    ],
    [compact, onOpenIncident, onOpenTeam, onComplete, actions],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: compact ? 4 : 10 } },
  });

  return (
    <div>
      {!compact && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
          <SearchInput value={q} onChange={setQ} placeholder="Search team, location or incident" className="w-full sm:w-72" />
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 w-44" aria-label="Filter by status">
            <option value="all">All statuses</option>
            {["AVAILABLE", "ASSIGNED", "EN_ROUTE", "ON_SCENE", "STANDBY"].map((s) => <option key={s} value={s}>{s.replace("_", " ").toLowerCase()}</option>)}
          </Select>
        </div>
      )}
      <div className={cn("overflow-x-auto scrollbar-thin", compact ? "mx-4 rounded-[8px] border border-line" : "border-y border-line")}>
        <table className="w-full min-w-[620px] text-[13px]">
          <thead className="bg-[#F7FAFA] text-left text-[12px] text-muted">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {!compact && <th className="w-8" />}
                {hg.headers.map((h) => (
                  <th key={h.id} className="px-3 py-2 font-medium whitespace-nowrap">
                    {h.column.getCanSort() ? (
                      <button type="button" className="inline-flex items-center gap-1 hover:text-ink" onClick={h.column.getToggleSortingHandler()}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        <ArrowUpDown className="size-3 opacity-50" />
                      </button>
                    ) : flexRender(h.column.columnDef.header, h.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => (
              <Fragment key={r.id}>
                <tr className="border-t border-line hover:bg-canvas/60">
                  {!compact && (
                    <td className="pl-3">
                      <button type="button" aria-expanded={expanded === r.original.team.id} aria-label="Expand row" onClick={() => setExpanded(expanded === r.original.team.id ? null : r.original.team.id)} className="rounded p-0.5 text-muted hover:bg-white">
                        <ChevronDown className={cn("size-4 transition-transform", expanded === r.original.team.id && "rotate-180")} />
                      </button>
                    </td>
                  )}
                  {r.getVisibleCells().map((c) => <td key={c.id} className={cn("px-3 whitespace-nowrap", compact ? "py-2" : "py-2.5")}>{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}
                </tr>
                {expanded === r.original.team.id && (
                  <tr className="bg-canvas/50">
                    <td />
                    <td colSpan={r.getVisibleCells().length} className="px-3 py-3 text-[12.5px]">
                      <div className="grid gap-2 sm:grid-cols-4">
                        <div><span className="text-muted">Lead</span><div>{r.original.team.lead}</div></div>
                        <div><span className="text-muted">Agency</span><div>{r.original.team.agency}</div></div>
                        <div><span className="text-muted">Contact</span><div>{r.original.team.contact}</div></div>
                        <div><span className="text-muted">Last update</span><div>{r.original.mission ? fmtTime(r.original.mission.updatedAt) : "—"}</div></div>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {!rows.length && <tr><td colSpan={8} className="py-8 text-center text-muted">No teams match the current filters.</td></tr>}
          </tbody>
        </table>
      </div>
      {compact ? (
        <div className="flex items-center justify-between px-4 py-2 text-xs text-muted">
          <span>{rows.length} teams</span>
          <div className="flex gap-1">
            <Button size="xs" variant="ghost" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>Prev</Button>
            <Button size="xs" variant="ghost" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>Next</Button>
          </div>
        </div>
      ) : (
        <Pagination page={table.getState().pagination.pageIndex} pages={table.getPageCount()} onPage={(p) => table.setPageIndex(p)} total={rows.length} label="teams" />
      )}
    </div>
  );
}
