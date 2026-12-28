import { useState } from "react";
import { toast } from "sonner";
import { Button, Checkbox, Dialog, Field, Input, Textarea } from "@/components/ui";
import { useStore } from "@/data/store";

export function CompleteMissionDialog({ missionId, onClose }: { missionId: string | null; onClose: () => void }) {
  const { data, actions } = useStore();
  const m = data.missions.find((x) => x.id === missionId);
  const [rescued, setRescued] = useState("");
  const [notes, setNotes] = useState("");
  const [release, setRelease] = useState(true);
  if (!m) return null;
  const inc = data.incidents.find((i) => i.id === m.incidentId);
  return (
    <Dialog
      open={!!m}
      onOpenChange={(o) => !o && onClose()}
      title={`Report mission outcome — ${m.incidentId}`}
      description={inc?.title}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={rescued === "" || notes.trim().length < 3} onClick={() => { actions.completeMission(m.id, +rescued, notes.trim(), release); toast.success("Outcome recorded", { description: "Command center will confirm incident resolution." }); onClose(); }}>Submit outcome</Button></>}
    >
      <div className="space-y-3">
        <Field label="People rescued / evacuated" htmlFor="cm-r" required><Input id="cm-r" inputMode="numeric" value={rescued} onChange={(e) => setRescued(e.target.value.replace(/\D/g, ""))} /></Field>
        <Field label="Outcome notes" htmlFor="cm-n" required hint="Condition of people, handover to medical / shelter, remaining hazards"><Textarea id="cm-n" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <Checkbox label="Release resources allocated to this mission back to inventory" checked={release} onChange={(e) => setRelease(e.target.checked)} />
        <p className="text-xs text-muted">The incident remains open until the command center confirms resolution.</p>
      </div>
    </Dialog>
  );
}
