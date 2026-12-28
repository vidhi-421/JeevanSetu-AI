import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 32" className={cn("h-8 w-10", className)} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 19c5-9 11-12 17-12s12 3 17 12" />
      <path d="M9 19v-7M15 19V9M20 19V7.5M25 19V9M31 19v-7" strokeWidth="1.6" />
      <path d="M2 24c3 0 3 2 6 2s3-2 6-2 3 2 6 2 3-2 6-2 3 2 6 2 3-2 6-2" className="text-accent" stroke="#6FA8AD" />
    </svg>
  );
}

export function Brand({ collapsed, light = true, subtitle = "FLOOD INTEL" }: { collapsed?: boolean; light?: boolean; subtitle?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", light ? "text-sidebar-text" : "text-ocean-900")}>
      <BrandMark className="shrink-0" />
      {!collapsed && (
        <div className="leading-none">
          <div className="font-heading text-[19px] font-semibold tracking-[-0.01em]">JeevanSetu AI</div>
          <div className={cn("text-[9.5px] font-medium tracking-[0.12em] mt-1", light ? "text-accent" : "text-ocean-700")}>{subtitle}</div>
        </div>
      )}
    </div>
  );
}
