import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button, SeverityBadge, Badge } from "@/components/ui";
import type { Incident, Severity } from "@/data/types";
import { useStore } from "@/data/store";
import { cn, timeAgo, titleCase } from "@/lib/utils";

const RANK: Record<Severity, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
export const sortByPriority = (a: Incident, b: Incident) => RANK[a.severity] - RANK[b.severity] || b.priority.score - a.priority.score || b.reportedAt.localeCompare(a.reportedAt);

export function PriorityList({ incidents, onOpen, onAssign, limit, expandable }: { incidents: Incident[]; onOpen: (id: string) => void; onAssign: (id: string) => void; limit?: number; expandable?: boolean }) {
  const { data } = useStore();
  const [expanded, setExpanded] = useState<string | null>(null);
  const list = incidents.filter((i) => !i.missionId && ["REPORTED", "VERIFIED"].includes(i.status)).sort(sortByPriority).slice(0, limit);
  if (!list.length) return <p className="px-4 py-8 text-center text-sm text-muted">No incidents awaiting action in this region.</p>;
  return (
    <ul className="space-y-2 px-3 pb-3">
      {list.map((i) => {
        const team = data.teams.find((t) => t.id === i.assignedTeamId);
        const action = i.verification === "VERIFIED" ? (
          <Button size="xs" variant="secondary" onClick={() => onAssign(i.id)}>Dispatch Team</Button>
        ) : i.severity === "CRITICAL" || i.severity === "HIGH" ? (
          <Button size="xs" variant="secondary" onClick={() => onOpen(i.id)}>Review & Dispatch</Button>
        ) : (
          <Button size="xs" variant="secondary" onClick={() => onOpen(i.id)}>Review</Button>
        );
        const note = i.evidence.find((e) => e.type === "voice" && e.verified)
          ? "Evidence: Emergency call audio verified"
          : i.severity === "CRITICAL"
            ? `Simulated recommendation: ${i.priority.recommendation}`
            : null;
        return (
          <li key={i.id} className="rounded-[10px] border border-line bg-white transition-shadow hover:shadow-card">
            <div className="flex items-start gap-3 px-3 py-2.5">
              <button type="button" onClick={() => onOpen(i.id)} className="min-w-0 flex-1 text-left">
                <div className="font-heading text-[13.5px] font-semibold text-ink">{i.id} — {i.area}</div>
                <div className="mt-0.5 text-[13px] text-ink/90 leading-snug">{i.title}</div>
                {note && <div className="mt-0.5 text-[11.5px] text-muted">{note}</div>}
              </button>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <SeverityBadge severity={i.severity} />
                {action}
              </div>
            </div>
            {expandable && (
              <>
                <button type="button" onClick={() => setExpanded(expanded === i.id ? null : i.id)} className="flex w-full items-center gap-1 border-t border-line px-3 py-1 text-[11px] text-muted hover:bg-canvas" aria-expanded={expanded === i.id}>
                  <ChevronDown className={cn("size-3 transition-transform", expanded === i.id && "rotate-180")} /> {timeAgo(i.reportedAt)} · {i.peopleAffected ?? "?"} affected · {titleCase(i.verification)}
                </button>
                {expanded === i.id && (
                  <div className="grid grid-cols-2 gap-2 border-t border-line bg-canvas/50 px-3 py-2 text-[12px]">
                    <div>Trapped: <strong>{i.peopleTrapped ?? "Unknown"}</strong></div>
                    <div>Injuries: <strong>{i.injuries === null ? "Unknown" : i.injuries ? "Yes" : "No"}</strong></div>
                    <div>Source: {i.source}</div>
                    <div>Assignment: {team?.name ?? "Unassigned"}</div>
                    <div className="col-span-2"><Badge tone="neutral">Score {i.priority.score}</Badge> <span className="text-muted">Uncertainty {(i.priority.uncertainty * 100).toFixed(0)}%</span></div>
                  </div>
                )}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
