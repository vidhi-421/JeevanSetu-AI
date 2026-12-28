import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { Button, Dialog, Field, Input, MissionBadge, Textarea } from "@/components/ui";
import { useStore, useRegionData } from "@/data/store";
import { cn, fmtDistance, haversineM } from "@/lib/utils";
import type { Team } from "@/data/types";

export function AssignTeamDialog({ open, onOpenChange, incidentId, teams }: { open: boolean; onOpenChange: (o: boolean) => void; incidentId: string; teams: Team[] }) {
  const { data, actions } = useStore();
  const { resources } = useRegionData();
  const inc = data.incidents.find((i) => i.id === incidentId);
  const [teamId, setTeamId] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [qty, setQty] = useState<Record<string, string>>({});
  const ranked = useMemo(
    () => (inc ? teams.map((t) => ({ t, d: haversineM([t.lat, t.lng], [inc.lat, inc.lng]) })).sort((a, b) => Number(!!a.t.missionId) - Number(!!b.t.missionId) || a.d - b.d) : []),
    [teams, inc],
  );
  if (!inc) return null;
  const errors = resources.map((r) => (+(qty[r.id] || 0) > r.total - r.allocated ? r.id : null)).filter(Boolean);

  const submit = () => {
    const res = actions.assignTeam(incidentId, teamId, notes, resources.map((r) => ({ resourceId: r.id, quantity: +(qty[r.id] || 0) })));
    if (res.ok) {
      toast.success("Team assigned", { description: `${data.teams.find((t) => t.id === teamId)?.name} → ${incidentId}` });
      onOpenChange(false);
      setTeamId("");
      setQty({});
    } else toast.error(res.error);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={`Assign rescue team — ${incidentId}`}
      description={`${inc.title} · ${inc.area}`}
      footer={<><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={!teamId || inc.verification !== "VERIFIED" || errors.length > 0} onClick={submit}>Confirm dispatch</Button></>}
    >
      {inc.verification !== "VERIFIED" && (
        <div className="mb-3 flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          <AlertTriangle className="size-4" /> Human verification is required before dispatch.
          <Button size="xs" variant="secondary" className="ml-auto" onClick={() => actions.verifyIncident(inc.id)}>Verify now</Button>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-[1fr_260px]">
        <div>
          <div className="mb-1.5 text-[13px] font-medium">Select team (sorted by availability and straight-line distance)</div>
          <div role="radiogroup" className="max-h-72 space-y-1.5 overflow-y-auto scrollbar-thin pr-1">
            {ranked.map(({ t, d }) => (
              <label key={t.id} className={cn("flex cursor-pointer items-center gap-3 rounded-[10px] border px-3 py-2 text-[13px]", teamId === t.id ? "border-ocean-700 bg-accent-50" : "border-line hover:bg-canvas", t.missionId && "opacity-50 cursor-not-allowed")}>
                <input type="radio" name="team" className="accent-[#1D444E]" value={t.id} disabled={!!t.missionId} checked={teamId === t.id} onChange={() => setTeamId(t.id)} />
                <span className="flex-1">
                  <span className="font-medium">{t.name}</span>
                  <span className="block text-xs text-muted">{t.personnel} personnel · {t.equipment.join(", ")} · {t.area}</span>
                </span>
                <span className="text-right">
                  <MissionBadge status={t.status} />
                  <span className="block text-[11px] text-muted tabular mt-0.5">{fmtDistance(d)}</span>
                </span>
              </label>
            ))}
          </div>
          <Field label="Instructions" htmlFor="as-notes" className="mt-3"><Textarea id="as-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-16" placeholder="Access route, hazards, contact…" /></Field>
        </div>
        <div>
          <div className="mb-1.5 text-[13px] font-medium">Allocate resources (optional)</div>
          <div className="space-y-2">
            {resources.map((r) => (
              <Field key={r.id} label={<span className="text-xs">{r.name} <span className="text-muted">({r.total - r.allocated} {r.unit} free)</span></span>} htmlFor={`q-${r.id}`} error={errors.includes(r.id) ? "Exceeds available quantity" : undefined}>
                <Input id={`q-${r.id}`} inputMode="numeric" className="h-8" value={qty[r.id] ?? ""} onChange={(e) => setQty({ ...qty, [r.id]: e.target.value.replace(/\D/g, "") })} placeholder="0" aria-invalid={errors.includes(r.id)} />
              </Field>
            ))}
          </div>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted">Distances are straight-line estimates; road routes are not verified as safe.</p>
    </Dialog>
  );
}
