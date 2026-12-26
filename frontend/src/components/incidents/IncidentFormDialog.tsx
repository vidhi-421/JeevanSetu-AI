import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Button, Dialog, Field, Input, Select, Textarea } from "@/components/ui";
import { FloodMap } from "@/components/map/FloodMap";
import { useStore } from "@/data/store";
import { titleCase } from "@/lib/utils";
import type { Incident, IncidentCategory } from "@/data/types";
import { scorePriority } from "@/lib/priority";

const CATS = ["PEOPLE_TRAPPED", "MEDICAL_EMERGENCY", "EVACUATION_NEEDED", "RESIDENTIAL_FLOODING", "SUPPLY_SHORTAGE", "INFRASTRUCTURE_DAMAGE", "WATERLOGGING"] as const;
const optNum = z.string().regex(/^\d*$/, "Numbers only").optional();
const schema = z.object({
  title: z.string().min(3, "Title is required").max(200),
  description: z.string().min(10, "Describe the situation (min 10 characters)").max(4000),
  area: z.string().min(2, "Locality is required"),
  category: z.enum(CATS),
  peopleAffected: optNum,
  peopleTrapped: optNum,
  injuries: z.enum(["unknown", "yes", "no"]),
  vulnerable: z.string().optional(),
  lat: z.number({ message: "Pick a location on the map" }).min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
type FormValues = z.infer<typeof schema>;

export function IncidentFormDialog({ open, onOpenChange, incident, initialPos, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; incident?: Incident; initialPos?: [number, number] | null; onCreated?: (id: string) => void }) {
  const { region, regionId, actions } = useStore();
  const { register, handleSubmit, setValue, watch, reset, formState: { errors } } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    reset(
      incident
        ? {
            title: incident.title, description: incident.description, area: incident.area, category: incident.category,
            peopleAffected: incident.peopleAffected?.toString() ?? "", peopleTrapped: incident.peopleTrapped?.toString() ?? "",
            injuries: incident.injuries === null ? "unknown" : incident.injuries ? "yes" : "no", vulnerable: incident.vulnerable.join(", "), lat: incident.lat, lng: incident.lng,
          }
        : { title: "", description: "", area: "", category: "RESIDENTIAL_FLOODING", peopleAffected: "", peopleTrapped: "", injuries: "unknown", vulnerable: "", lat: initialPos?.[0] as number, lng: initialPos?.[1] as number },
    );
  }, [open, incident, initialPos, reset]);

  const lat = watch("lat");
  const lng = watch("lng");
  const onSubmit = (v: FormValues) => {
    const common = {
      title: v.title, description: v.description, area: v.area, category: v.category as IncidentCategory, lat: v.lat, lng: v.lng,
      peopleAffected: v.peopleAffected ? +v.peopleAffected : null, peopleTrapped: v.peopleTrapped ? +v.peopleTrapped : null,
      injuries: v.injuries === "unknown" ? null : v.injuries === "yes", vulnerable: (v.vulnerable ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    };
    if (incident) {
      const p = scorePriority(common);
      actions.updateIncident(incident.id, { ...common, severity: incident.aiReview === "OVERRIDDEN" ? incident.severity : p.severity, priority: { ...incident.priority, score: p.score, factors: p.factors, uncertainty: p.uncertainty } });
      toast.success(`${incident.id} updated`);
    } else {
      const id = actions.createIncident({ ...common, regionId, language: "en", source: "admin", simulated: true });
      toast.success(`Incident ${id} created`, { description: "Added to the priority queue for verification." });
      onCreated?.(id);
    }
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={incident ? `Edit ${incident.id}` : "Create incident"}
      description={incident ? "Changes are recorded in the audit history." : "Command-center entry. Click the map to set the exact location."}
      footer={<><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={handleSubmit(onSubmit)}>{incident ? "Save changes" : "Create incident"}</Button></>}
    >
      <form className="grid gap-4 md:grid-cols-2" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="space-y-3">
          <Field label="Title" htmlFor="f-title" error={errors.title?.message} required><Input id="f-title" {...register("title")} aria-invalid={!!errors.title} /></Field>
          <Field label="Description" htmlFor="f-desc" error={errors.description?.message} required><Textarea id="f-desc" {...register("description")} aria-invalid={!!errors.description} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category" htmlFor="f-cat"><Select id="f-cat" {...register("category")}>{CATS.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}</Select></Field>
            <Field label="Injuries" htmlFor="f-inj"><Select id="f-inj" {...register("injuries")}><option value="unknown">Unknown</option><option value="yes">Yes</option><option value="no">No</option></Select></Field>
            <Field label="People affected" htmlFor="f-pa" error={errors.peopleAffected?.message}><Input id="f-pa" inputMode="numeric" {...register("peopleAffected")} placeholder="Unknown" /></Field>
            <Field label="People trapped" htmlFor="f-pt" error={errors.peopleTrapped?.message}><Input id="f-pt" inputMode="numeric" {...register("peopleTrapped")} placeholder="Unknown" /></Field>
          </div>
          <Field label="Vulnerable groups" htmlFor="f-vul" hint="Comma separated"><Input id="f-vul" {...register("vulnerable")} /></Field>
        </div>
        <div className="space-y-3">
          <Field label="Locality / landmark" htmlFor="f-area" error={errors.area?.message} required><Input id="f-area" {...register("area")} aria-invalid={!!errors.area} /></Field>
          <FloodMap
            center={lat && lng ? [lat, lng] : region.center}
            zoom={lat ? 14 : region.zoom}
            regionId={regionId}
            onPick={(a, b) => { setValue("lat", +a.toFixed(6), { shouldValidate: true }); setValue("lng", +b.toFixed(6), { shouldValidate: true }); }}
            picked={lat && lng ? [lat, lng] : null}
            showLayerPanel={false}
            showLegend={false}
            className="h-72 border border-line"
          />
          <p className={errors.lat ? "text-xs text-critical" : "text-xs text-muted"}>{lat && lng ? `Selected: ${lat.toFixed(5)}, ${lng.toFixed(5)}` : errors.lat?.message ?? "Click on the map to choose the location"}</p>
        </div>
      </form>
    </Dialog>
  );
}
