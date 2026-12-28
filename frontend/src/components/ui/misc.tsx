import type { ReactNode } from "react";
import { AlertTriangle, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center py-10 px-6", className)}>
      <div className="mb-3 grid size-11 place-items-center rounded-full bg-accent-50 text-ocean-700">{icon ?? <Inbox className="size-5" />}</div>
      <p className="font-heading font-semibold text-ink">{title}</p>
      {description && <p className="text-sm text-muted mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-center gap-3 rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-critical">
      <AlertTriangle className="size-4 shrink-0" />
      <span className="flex-1">{message}</span>
      {onRetry && <Button size="xs" variant="outlineDanger" onClick={onRetry}>Retry</Button>}
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => <div className={cn("animate-pulse rounded-md bg-slate-200/70", className)} />;

export function InventoryBar({ used, total, className }: { used: number; total: number; className?: string }) {
  const pct = total ? Math.min(100, (used / total) * 100) : 0;
  return (
    <div className={cn("relative h-2.5 w-full rounded-full bg-[#E3EBEC] overflow-hidden", className)} role="meter" aria-valuemin={0} aria-valuemax={total} aria-valuenow={used}>
      <div className="h-full rounded-full bg-gradient-to-r from-ocean-900 to-ocean-700 transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Sparkline({ values, color = "#285C63", className }: { values: number[]; color?: string; className?: string }) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const pts = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * 100, 30 - ((v - min) / (max - min || 1)) * 26 - 2]);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const id = `sg-${color.replace("#", "")}`;
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className={cn("h-9 w-24", className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".18" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L100,32 L0,32 Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

export function Pagination({ page, pages, onPage, total, label = "items" }: { page: number; pages: number; onPage: (p: number) => void; total: number; label?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-line text-xs text-muted">
      <span className="tabular">{total} {label}</span>
      <div className="flex items-center gap-1">
        <Button size="xs" variant="secondary" disabled={page <= 0} onClick={() => onPage(page - 1)}>Previous</Button>
        <span className="px-2 tabular">Page {pages ? page + 1 : 0} of {pages}</span>
        <Button size="xs" variant="secondary" disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>Next</Button>
      </div>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <svg className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? "Search…"}
        aria-label={placeholder ?? "Search"}
        className="h-9 w-full rounded-[10px] border border-line bg-white pl-9 pr-3 text-sm placeholder:text-slate-400 focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/20"
      />
    </div>
  );
}
