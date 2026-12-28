import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { MissionStatus, Severity, TeamStatus } from "@/data/types";

const tones = {
  critical: "bg-red-50 text-critical border-red-200",
  high: "bg-amber-50 text-warning border-amber-200",
  medium: "bg-yellow-50 text-yellow-700 border-yellow-200",
  low: "bg-accent-50 text-ocean-700 border-accent-100",
  success: "bg-green-50 text-success border-green-200",
  info: "bg-sky-50 text-sky-700 border-sky-200",
  neutral: "bg-slate-50 text-slate-600 border-slate-200",
  ocean: "bg-ocean-900 text-white border-ocean-900",
  demo: "bg-amber-50 text-amber-800 border-amber-200",
} as const;
export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-md border px-1.5 py-[1px] text-[11px] font-semibold leading-[18px] whitespace-nowrap", tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

export const severityTone = (s: Severity): Tone => ({ CRITICAL: "critical", HIGH: "high", MEDIUM: "medium", LOW: "low" } as const)[s];
export function SeverityBadge({ severity }: { severity: Severity }) {
  return <Badge tone={severityTone(severity)} className="uppercase tracking-wide text-[10px]">{severity}</Badge>;
}

const missionTone: Record<MissionStatus | TeamStatus, { tone: Tone; label: string }> = {
  AVAILABLE: { tone: "success", label: "Available" },
  STANDBY: { tone: "neutral", label: "Standby" },
  ASSIGNED: { tone: "info", label: "Assigned" },
  EN_ROUTE: { tone: "high", label: "En Route" },
  ON_SCENE: { tone: "success", label: "On Scene" },
  COMPLETED: { tone: "low", label: "Completed" },
  CANCELLED: { tone: "neutral", label: "Cancelled" },
};
export function MissionBadge({ status }: { status: MissionStatus | TeamStatus }) {
  const m = missionTone[status];
  return <Badge tone={m.tone} className="font-medium text-xs rounded-full px-2.5">{m.label}</Badge>;
}

export function DemoBadge({ children = "Simulated" }: { children?: ReactNode }) {
  return <Badge tone="demo" className="font-medium">{children}</Badge>;
}
