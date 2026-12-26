import { InventoryBar } from "@/components/ui";
import type { Resource } from "@/data/types";
import { fmtNum } from "@/lib/utils";

const SUFFIX: Partial<Record<Resource["category"], string>> = { BOATS: " Active", MEDICAL: " Deployed" };

export function ResourceLogistics({ resources, onOpen, limit }: { resources: Resource[]; onOpen?: (id: string) => void; limit?: number }) {
  return (
    <ul className="space-y-[11px] px-4">
      {resources.slice(0, limit).map((r) => {
        const pct = Math.round((r.allocated / r.total) * 100);
        return (
          <li key={r.id}>
            <button type="button" onClick={() => onOpen?.(r.id)} className="grid w-full grid-cols-[minmax(0,1.25fr)_minmax(0,0.8fr)_minmax(0,1fr)_38px] items-center gap-3 text-left text-[13px] hover:opacity-80">
              <span className="truncate">{r.name}{r.category === "WATER" ? " (L)" : ""}</span>
              <span className="tabular text-right whitespace-nowrap">{fmtNum(r.allocated)} / {fmtNum(r.total)}{SUFFIX[r.category] ?? ""}</span>
              <InventoryBar used={r.allocated} total={r.total} />
              <span className="tabular text-right text-muted">{pct}%</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
