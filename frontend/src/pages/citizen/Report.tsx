import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Camera, CheckCircle2, CloudOff, Crosshair, HeartPulse, Home, Loader2, Mic, Minus, Package, Plus, Square, Trash2, Users, Waves, Zap, Car } from "lucide-react";
import { Button, Card, Checkbox, Field, Input, Textarea } from "@/components/ui";
import { FloodMap } from "@/components/map/FloodMap";
import { useStore } from "@/data/store";
import { submitReport, type SubmitResult } from "@/lib/report";
import { useOnline } from "@/lib/hooks";
import type { IncidentCategory } from "@/data/types";
import { cn, titleCase } from "@/lib/utils";

const CATS: { v: IncidentCategory; icon: typeof Users; label: string; hi: string }[] = [
  { v: "PEOPLE_TRAPPED", icon: Users, label: "People trapped", hi: "लोग फंसे हैं" },
  { v: "MEDICAL_EMERGENCY", icon: HeartPulse, label: "Medical emergency", hi: "चिकित्सा आपातकाल" },
  { v: "EVACUATION_NEEDED", icon: Car, label: "Need evacuation", hi: "निकासी चाहिए" },
  { v: "RESIDENTIAL_FLOODING", icon: Home, label: "House flooded", hi: "घर में पानी" },
  { v: "SUPPLY_SHORTAGE", icon: Package, label: "Food / water", hi: "भोजन / पानी" },
  { v: "INFRASTRUCTURE_DAMAGE", icon: Zap, label: "Electric / structure", hi: "बिजली / ढांचा" },
  { v: "WATERLOGGING", icon: Waves, label: "Waterlogging", hi: "जलभराव" },
];
const VULN = ["elderly", "children", "pregnant woman", "person with disability", "sick person"];

function Stepper({ label, value, onChange, id }: { label: string; value: number | null; onChange: (v: number | null) => void; id: string }) {
  return (
    <div>
      <label htmlFor={id} className="text-[13px] font-medium">{label}</label>
      <div className="mt-1.5 flex items-center gap-2">
        <button type="button" aria-label={`Decrease ${label}`} onClick={() => onChange(Math.max(0, (value ?? 0) - 1))} className="grid size-12 place-items-center rounded-[10px] border border-line bg-white"><Minus className="size-5" /></button>
        <input id={id} inputMode="numeric" value={value ?? ""} placeholder="?" onChange={(e) => onChange(e.target.value === "" ? null : +e.target.value.replace(/\D/g, ""))} className="h-12 w-20 rounded-[10px] border border-line text-center font-heading text-xl tabular focus:outline-none focus:border-accent" />
        <button type="button" aria-label={`Increase ${label}`} onClick={() => onChange((value ?? 0) + 1)} className="grid size-12 place-items-center rounded-[10px] border border-line bg-white"><Plus className="size-5" /></button>
      </div>
    </div>
  );
}

export default function Report() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const online = useOnline();
  const { region, regionId, actions } = useStore();
  const [step, setStep] = useState<"form" | "preview" | "done">("form");
  const [cat, setCat] = useState<IncidentCategory | null>(null);
  const [desc, setDesc] = useState("");
  const [area, setArea] = useState("");
  const [pos, setPos] = useState<[number, number] | null>(null);
  const [gps, setGps] = useState<"idle" | "busy" | "denied">("idle");
  const [affected, setAffected] = useState<number | null>(null);
  const [trapped, setTrapped] = useState<number | null>(null);
  const [injuries, setInjuries] = useState<boolean | null>(null);
  const [vuln, setVuln] = useState<string[]>([]);
  const [phone, setPhone] = useState("");
  const [photo, setPhoto] = useState<{ url: string; name: string } | null>(null);
  const [audio, setAudio] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const recRef = useRef<MediaRecorder | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => { recRef.current?.stream.getTracks().forEach((t) => t.stop()); }, []);

  const locate = () => {
    if (!navigator.geolocation) return setGps("denied");
    setGps("busy");
    navigator.geolocation.getCurrentPosition((p) => { setPos([p.coords.latitude, p.coords.longitude]); setGps("idle"); }, () => setGps("denied"), { enableHighAccuracy: true, timeout: 12000 });
  };
  const toggleRecord = async () => {
    if (recording) { recRef.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.onstop = () => { setAudio(URL.createObjectURL(new Blob(chunks, { type: mr.mimeType }))); stream.getTracks().forEach((t) => t.stop()); setRecording(false); };
      mr.start();
      recRef.current = mr;
      setRecording(true);
    } catch {
      setErrors(["Microphone permission denied — you can type your description instead."]);
    }
  };
  const validate = () => {
    const e: string[] = [];
    if (!cat) e.push("Choose the type of emergency");
    if (!pos) e.push("Set your location (GPS or tap on the map)");
    if (desc.trim().length < 10 && !audio) e.push("Describe what is happening (at least 10 characters) or record a voice note");
    setErrors(e);
    return e.length === 0;
  };
  const submit = async () => {
    setBusy(true);
    const res = await submitReport(
      {
        title: `${CATS.find((c) => c.v === cat)?.label} — ${area || "citizen location"}`,
        description: desc.trim() || "Voice note attached (transcription not available)",
        language: i18n.language, category: cat!, area: area || "Shared GPS location", lat: pos![0], lng: pos![1],
        peopleAffected: affected, peopleTrapped: trapped, injuries, vulnerable: vuln, contactPhone: phone || undefined,
        source: "citizen-app", regionId, hasImage: !!photo, hasVoice: !!audio,
      },
      actions.createIncident,
    );
    setBusy(false);
    setResult(res);
    setStep("done");
  };

  if (step === "done" && result) {
    const ok = result.state === "SUBMITTED";
    const Icon = ok ? CheckCircle2 : result.state === "FAILED" ? AlertTriangle : CloudOff;
    return (
      <div className="mx-auto max-w-xl">
        <Card className="p-6 text-center">
          <Icon className={cn("mx-auto size-12", ok ? "text-success" : result.state === "FAILED" ? "text-critical" : "text-warning")} />
          <h1 className="mt-3 font-heading text-xl font-semibold">{ok ? t("report.submitted") : result.state === "SAVED_OFFLINE" ? t("report.savedOffline") : result.state === "WAITING" ? t("report.waiting") : result.state === "FAILED" ? t("report.failed") : "Recorded locally (demo)"}</h1>
          <p className="mt-2 text-sm text-muted">{result.message}</p>
          <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-critical">{t("common.notEmergencyService")}</p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            {result.incidentId && <Button size="lg" onClick={() => navigate(`/citizen/reports/${result.incidentId}`)}>Track this report</Button>}
            {!ok && result.state !== "LOCAL_DEMO" && <Button size="lg" variant="secondary" onClick={() => navigate("/citizen/drafts")}>Open offline drafts</Button>}
            <Button size="lg" variant="secondary" onClick={() => navigate("/citizen")}>Back to dashboard</Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">{t("report.title")}</h1>
          <p className="text-sm text-muted">{online ? "Your report goes to the JeevanSetu backend for human review." : "You are offline — the report will be saved encrypted on this device."}</p>
        </div>
        <a href="tel:112" className="shrink-0 rounded-[10px] bg-critical px-4 py-3 text-center font-heading text-sm font-semibold text-white shadow-card">Call 112</a>
      </div>
      {errors.length > 0 && <div role="alert" className="mb-3 rounded-[10px] border border-red-200 bg-red-50 p-3 text-sm text-critical">{errors.map((e) => <div key={e}>• {e}</div>)}</div>}

      {step === "form" ? (
        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="mb-3 font-heading font-semibold">{t("report.category")} <span className="text-critical">*</span></h2>
            <div role="radiogroup" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CATS.map((c) => (
                <button key={c.v} type="button" role="radio" aria-checked={cat === c.v} onClick={() => setCat(c.v)} className={cn("flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-[12px] border-2 p-2 text-center text-[13px] font-medium transition-colors", cat === c.v ? "border-ocean-800 bg-accent-50" : "border-line bg-white hover:border-accent")}>
                  <c.icon className={cn("size-6", c.v === "PEOPLE_TRAPPED" || c.v === "MEDICAL_EMERGENCY" ? "text-critical" : "text-ocean-700")} />
                  {i18n.language === "hi" ? c.hi : c.label}
                </button>
              ))}
            </div>
          </Card>
          <Card className="p-4 space-y-3">
            <h2 className="font-heading font-semibold">{t("report.location")} <span className="text-critical">*</span></h2>
            <Button size="lg" className="w-full sm:w-auto" onClick={locate} loading={gps === "busy"}><Crosshair className="size-5" />{t("report.useGps")}</Button>
            {gps === "denied" && <p className="text-sm text-warning">Location permission unavailable — tap your location on the map instead.</p>}
            <FloodMap center={pos ?? region.center} zoom={pos ? 16 : region.zoom} regionId={regionId} onPick={(a, b) => setPos([a, b])} picked={pos} showLayerPanel={false} showLegend={false} className="h-64 border border-line" />
            <p className="text-xs text-muted">{pos ? `Selected: ${pos[0].toFixed(5)}, ${pos[1].toFixed(5)}` : "Tap the map to set the exact location."}</p>
            <Field label="Landmark / locality" htmlFor="r-area"><Input id="r-area" className="h-12 text-base" value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. near Yamuna Bazaar Hanuman Mandir" /></Field>
          </Card>
          <Card className="p-4 space-y-4">
            <Field label={t("report.describe")} htmlFor="r-desc"><Textarea id="r-desc" lang={i18n.language} className="text-base" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="मेरे घर में पानी भर गया है… / Water has entered my house…" /></Field>
            <div className="flex flex-wrap gap-2">
              <Button size="lg" variant={recording ? "danger" : "secondary"} onClick={toggleRecord}>{recording ? <><Square className="size-5" />Stop recording</> : <><Mic className="size-5" />{t("report.voice")}</>}</Button>
              <Button size="lg" variant="secondary" onClick={() => fileRef.current?.click()}><Camera className="size-5" />{t("report.photo")}</Button>
              <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setPhoto({ url: URL.createObjectURL(f), name: f.name }); }} />
            </div>
            {audio && <div className="flex items-center gap-2"><audio controls src={audio} className="h-10 flex-1" /><Button size="icon" variant="ghost" aria-label="Remove voice note" onClick={() => setAudio(null)}><Trash2 className="size-4" /></Button></div>}
            {photo && <div className="flex items-center gap-3"><img src={photo.url} alt="Attached" className="h-20 w-28 rounded-md object-cover" /><span className="flex-1 truncate text-sm">{photo.name}</span><Button size="icon" variant="ghost" aria-label="Remove photo" onClick={() => setPhoto(null)}><Trash2 className="size-4" /></Button></div>}
            {(photo || audio) && <p className="text-xs text-muted">Media stays on this device in this demo; the backend upload endpoint is not yet connected.</p>}
          </Card>
          <Card className="p-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Stepper id="r-aff" label={t("report.affected")} value={affected} onChange={setAffected} />
              <Stepper id="r-tr" label={t("report.trapped")} value={trapped} onChange={setTrapped} />
            </div>
            <div>
              <div className="text-[13px] font-medium mb-1.5">{t("report.injuries")}</div>
              <div className="grid grid-cols-3 gap-2">
                {([[true, t("report.yes")], [false, t("report.no")], [null, t("report.unknown")]] as const).map(([v, l]) => (
                  <button key={String(v)} type="button" aria-pressed={injuries === v} onClick={() => setInjuries(v)} className={cn("h-12 rounded-[10px] border-2 font-medium", injuries === v ? "border-ocean-800 bg-accent-50" : "border-line bg-white")}>{l}</button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[13px] font-medium mb-1.5">{t("report.vulnerable")}</div>
              <div className="flex flex-wrap gap-2">
                {VULN.map((v) => <button key={v} type="button" aria-pressed={vuln.includes(v)} onClick={() => setVuln((x) => (x.includes(v) ? x.filter((y) => y !== v) : [...x, v]))} className={cn("min-h-11 rounded-full border-2 px-4 text-sm capitalize", vuln.includes(v) ? "border-ocean-800 bg-accent-50" : "border-line bg-white")}>{v}</button>)}
              </div>
            </div>
            <Field label="Contact phone (optional, shared only with responders)" htmlFor="r-ph"><Input id="r-ph" type="tel" className="h-12 text-base" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          </Card>
          <Button size="lg" variant="danger" className="h-14 w-full text-base" onClick={() => validate() && setStep("preview")}>{t("report.preview")}</Button>
        </div>
      ) : (
        <Card className="p-4 space-y-4">
          <h2 className="font-heading text-lg font-semibold">{t("report.preview")}</h2>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            {[
              ["Type", titleCase(cat!)], ["Location", `${area || "GPS location"} (${pos![0].toFixed(4)}, ${pos![1].toFixed(4)})`],
              ["Description", desc || "(voice note)"], [t("report.affected"), affected ?? "Unknown"], [t("report.trapped"), trapped ?? "Unknown"],
              [t("report.injuries"), injuries === null ? "Unknown" : injuries ? "Yes" : "No"], [t("report.vulnerable"), vuln.join(", ") || "None"],
              ["Evidence", [photo && "photo", audio && "voice note"].filter(Boolean).join(", ") || "Text only"],
            ].map(([k, v]) => <div key={k as string} className="rounded-md bg-canvas px-3 py-2"><dt className="text-xs text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}
          </dl>
          <Checkbox className="text-base" label={t("report.confirm")} checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button size="lg" variant="secondary" onClick={() => setStep("form")}>{t("common.back")}</Button>
            <Button size="lg" variant="danger" className="flex-1 h-14 text-base" disabled={!confirm || busy} onClick={submit}>{busy ? <><Loader2 className="size-5 animate-spin" />{t("report.submitting")}</> : online ? t("common.submit") : "Save offline"}</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
