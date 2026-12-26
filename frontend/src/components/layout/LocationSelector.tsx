import * as Popover from "@radix-ui/react-popover";
import { ChevronDown, Loader2, MapPin, Search } from "lucide-react";
import { useState } from "react";
import { REGIONS } from "@/data/regions";
import { useStore } from "@/data/store";
import { cn } from "@/lib/utils";

export interface GeoResult {
  name: string;
  lat: number;
  lng: number;
}

/** Nominatim geocoding (OSM). Called only on explicit submit to respect its usage policy. */
export async function geocode(q: string): Promise<GeoResult[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&limit=6&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { "Accept-Language": "en" } });
  if (!res.ok) throw new Error("Geocoding unavailable");
  const rows = (await res.json()) as { display_name: string; lat: string; lon: string }[];
  return rows.map((r) => ({ name: r.display_name, lat: +r.lat, lng: +r.lon }));
}

export function LocationSelector({ onPlace, className }: { onPlace?: (p: GeoResult) => void; className?: string }) {
  const { region, regionId, setRegionId } = useStore();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<GeoResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const search = async () => {
    if (!q.trim()) return;
    setBusy(true);
    setErr("");
    try {
      setResults(await geocode(q));
    } catch {
      setErr("Place search is unavailable right now.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" className={cn("inline-flex h-10 min-w-0 items-center gap-2 rounded-[10px] border border-line bg-white px-3 text-[13px] hover:bg-canvas", className)}>
          <MapPin className="size-4 shrink-0 text-muted" />
          <span className="truncate">{region.state}, India ({region.city} Region)</span>
          <ChevronDown className="size-3.5 shrink-0 opacity-60" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} className="z-[1100] w-[320px] rounded-[12px] border border-line bg-white p-2 shadow-pop">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              search();
            }}
            className="relative mb-2"
          >
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a place in India, press Enter" aria-label="Search place" className="h-9 w-full rounded-md border border-line pl-8 pr-8 text-sm focus:outline-none focus:border-accent" />
            {busy && <Loader2 className="absolute right-2.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted" />}
          </form>
          {err && <p className="px-2 pb-2 text-xs text-critical">{err}</p>}
          {results && (
            <div className="mb-2 border-b border-line pb-2">
              {results.length === 0 && <p className="px-2 text-xs text-muted">No places found.</p>}
              {results.map((r) => (
                <button key={`${r.lat}${r.lng}`} type="button" onClick={() => { onPlace?.(r); setOpen(false); }} className="block w-full rounded-md px-2 py-1.5 text-left text-xs hover:bg-canvas">
                  {r.name}
                </button>
              ))}
            </div>
          )}
          <div className="px-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted">Operational regions</div>
          {REGIONS.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => { setRegionId(r.id); setOpen(false); }}
              className={cn("flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-canvas", r.id === regionId && "bg-accent-50")}
            >
              <span>{r.city}, <span className="text-muted">{r.state}</span></span>
              {r.hasDemoData ? <span className="text-[10px] text-ocean-700">demo data</span> : <span className="text-[10px] text-muted">map only</span>}
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
