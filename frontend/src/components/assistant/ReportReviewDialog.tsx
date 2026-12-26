import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, CloudOff, Loader2, MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, Checkbox, Dialog, Field, Input, Select, Textarea } from "@/components/ui";
import { FloodMap } from "@/components/map/FloodMap";
import { useStore } from "@/data/store";
import { submitReport, type SubmitResult } from "@/lib/report";
import { useSession } from "@/lib/session";
import type { IncidentCategory } from "@/data/types";
import { titleCase } from "@/lib/utils";
import { useConversation } from "./ConversationContext";

const CATS: IncidentCategory[] = ["PEOPLE_TRAPPED", "MEDICAL_EMERGENCY", "EVACUATION_NEEDED", "RESIDENTIAL_FLOODING", "SUPPLY_SHORTAGE", "INFRASTRUCTURE_DAMAGE", "WATERLOGGING"];

/** Speak/Type → Extract → Review → Confirm → Create Incident. Never auto-submits. */
export function ReportReviewDialog() {
  const { t, i18n } = useTranslation();
  const { draft, setDraft, addSystem } = useConversation();
  const { region, regionId, actions } = useStore();
  const { session } = useSession();
  const navigate = useNavigate();
  const [form, setForm] = useState({ description: "", category: "RESIDENTIAL_FLOODING" as IncidentCategory, people: "", trapped: "", injuries: "unknown", vulnerable: "", area: "" });
  const [pos, setPos] = useState<[number, number] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const submittingRef = useRef(false);
  const [result, setResult] = useState<SubmitResult | null>(null);

  useEffect(() => {
    if (!draft) return;
    setForm({
      description: draft.description, category: draft.category, people: draft.peopleAffected?.toString() ?? "", trapped: draft.peopleTrapped?.toString() ?? "",
      injuries: draft.injuries === null ? "unknown" : draft.injuries ? "yes" : "no", vulnerable: draft.vulnerable.join(", "), area: draft.locationHint ?? "",
    });
    setPos(draft.lat && draft.lng ? [draft.lat, draft.lng] : null);
    setConfirm(false);
    setResult(null);
  }, [draft]);

  const close = () => setDraft(null);
  const submit = async () => {
    if (!pos || submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    try {
      const res = await submitReport(
        {
          title: `${titleCase(form.category)} reported via assistant`, description: form.description || "Reported via JeevanSetu assistant", language: i18n.language,
          category: form.category, area: form.area || "Location shared by citizen", lat: pos[0], lng: pos[1],
          peopleAffected: form.people ? +form.people : null, peopleTrapped: form.trapped ? +form.trapped : null,
          injuries: form.injuries === "unknown" ? null : form.injuries === "yes", vulnerable: form.vulnerable.split(",").map((s) => s.trim()).filter(Boolean),
          source: draft?.hasVoice ? "voice" : "chatbot", regionId, hasImage: draft?.hasImage, hasVoice: draft?.hasVoice,
        },
        actions.createIncident,
      );
      setResult(res);
      addSystem(`${res.state === "SUBMITTED" ? "✓" : "•"} ${res.message}`);
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  const icon = result?.state === "SUBMITTED" ? <CheckCircle2 className="size-5 text-success" /> : result?.state === "FAILED" ? <AlertTriangle className="size-5 text-critical" /> : <CloudOff className="size-5 text-warning" />;

  return (
    <Dialog
      open={!!draft}
      onOpenChange={(o) => !o && close()}
      size="lg"
      title={t("report.preview")}
      description="Prepared from your conversation. Check every field — nothing is sent until you confirm."
      footer={
        result ? (
          <>
            {result.incidentId && session?.role === "CITIZEN" && <Button variant="secondary" onClick={() => { close(); navigate(`/citizen/reports/${result.incidentId}`); }}>Track report</Button>}
            <Button onClick={close}>{t("common.close")}</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={close}>{t("common.cancel")}</Button>
            <Button variant="danger" disabled={!confirm || !pos} loading={busy} onClick={submit}>{t("common.submit")}</Button>
          </>
        )
      }
    >
      {result ? (
        <div className="flex items-start gap-3 rounded-[10px] border border-line bg-canvas p-4" role="status">
          {icon}
          <div>
            <div className="font-semibold">{result.state === "SUBMITTED" ? t("report.submitted") : result.state === "FAILED" ? t("report.failed") : result.state === "LOCAL_DEMO" ? "Local demo only" : result.state === "SAVED_OFFLINE" ? t("report.savedOffline") : t("report.waiting")}</div>
            <p className="text-sm text-muted mt-0.5">{result.message}</p>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <Field label={t("report.describe")} htmlFor="rv-desc"><Textarea id="rv-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <Field label={t("report.category")} htmlFor="rv-cat">
              <Select id="rv-cat" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as IncidentCategory })}>
                {CATS.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("report.affected")} htmlFor="rv-p"><Input id="rv-p" inputMode="numeric" value={form.people} onChange={(e) => setForm({ ...form, people: e.target.value.replace(/\D/g, "") })} placeholder="Unknown" /></Field>
              <Field label={t("report.trapped")} htmlFor="rv-t"><Input id="rv-t" inputMode="numeric" value={form.trapped} onChange={(e) => setForm({ ...form, trapped: e.target.value.replace(/\D/g, "") })} placeholder="Unknown" /></Field>
            </div>
            <Field label={t("report.injuries")} htmlFor="rv-i">
              <Select id="rv-i" value={form.injuries} onChange={(e) => setForm({ ...form, injuries: e.target.value })}>
                <option value="unknown">{t("report.unknown")}</option><option value="yes">{t("report.yes")}</option><option value="no">{t("report.no")}</option>
              </Select>
            </Field>
            <Field label={t("report.vulnerable")} htmlFor="rv-v" hint="Comma separated, e.g. elderly, children"><Input id="rv-v" value={form.vulnerable} onChange={(e) => setForm({ ...form, vulnerable: e.target.value })} /></Field>
          </div>
          <div className="space-y-3">
            <Field label={t("report.location")} htmlFor="rv-area" hint={pos ? `${pos[0].toFixed(5)}, ${pos[1].toFixed(5)}` : "Tap the map to set the exact location"} error={!pos ? "Location is required" : undefined}>
              <Input id="rv-area" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} placeholder="Landmark / locality" />
            </Field>
            <FloodMap center={pos ?? region.center} zoom={pos ? 15 : region.zoom} regionId={regionId} onPick={(a, b) => setPos([a, b])} picked={pos} showLayerPanel={false} showLegend={false} className="h-56 border border-line" />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigator.geolocation?.getCurrentPosition((p) => setPos([p.coords.latitude, p.coords.longitude]))}
            >
              <MapPin className="size-4" /> {t("report.useGps")}
            </Button>
            {draft?.missing.length ? <p className="text-xs text-warning">Missing details: {draft.missing.join(", ")}. Unknown values are flagged — never assumed safe.</p> : null}
            <Checkbox label={t("report.confirm")} checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
            {busy && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" />{t("report.submitting")}</p>}
          </div>
        </div>
      )}
    </Dialog>
  );
}
