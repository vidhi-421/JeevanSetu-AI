import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, ImageUp, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardHeader, DemoBadge, EmptyState, PageHeader, Select } from "@/components/ui";
import { useRegionData, useStore } from "@/data/store";
import type { ImageAnalysis as IA } from "@/data/types";
import { cn, fmtTime } from "@/lib/utils";

const SAMPLE_LABELS = ["Flood water", "Person", "Rooftop", "Vehicle", "Boat"];

/** Deterministic SAMPLE output derived from file name — no model is connected. */
function sampleDetections(name: string): IA["detections"] {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const n = 2 + (h % 3);
  return Array.from({ length: n }, (_, k) => {
    const s = (h >> (k * 5)) & 0xff;
    return { label: SAMPLE_LABELS[(h + k) % SAMPLE_LABELS.length], confidence: 0.55 + (s % 40) / 100, box: [5 + (s % 50), 8 + ((s >> 2) % 45), 22 + (s % 20), 18 + ((s >> 3) % 22)] as [number, number, number, number] };
  });
}

export default function ImageAnalysis() {
  const [params] = useSearchParams();
  const { data, actions } = useStore();
  const { active } = useRegionData();
  const [file, setFile] = useState<{ name: string; url: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [link, setLink] = useState(params.get("incident") ?? "");
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const result = data.analyses.find((a) => a.id === current);

  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);
  const accept = (f?: File) => {
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return toast.error("Use a JPEG, PNG or WebP image");
    if (f.size > 5 * 1024 * 1024) return toast.error("Image must be under 5 MB");
    setFile({ name: f.name, url: URL.createObjectURL(f) });
    setCurrent(null);
  };
  const run = () => {
    if (!file) return;
    setProgress(0);
    const t = setInterval(() => setProgress((p) => {
      if (p === null) return null;
      if (p >= 100) {
        clearInterval(t);
        const id = `IA-${Date.now().toString(36)}`;
        actions.addAnalysis({ id, fileName: file.name, at: new Date().toISOString(), detections: sampleDetections(file.name), verified: null, sample: true });
        setCurrent(id);
        return null;
      }
      return p + 20;
    }), 220);
  };

  return (
    <div className="mx-auto max-w-[1440px]">
      <PageHeader title="Image Analysis & Object Detection" subtitle="Upload citizen photos for evidence review. Cloud image analysis is not connected — results are clearly labelled samples." eyebrow={<DemoBadge>Sample results — no model connected</DemoBadge>} />
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader title="Analyze an image" subtitle="JPEG, PNG or WebP up to 5 MB. Images stay in this browser tab." />
          <div className="px-4 pb-4">
            {!file ? (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => { e.preventDefault(); setDrag(false); accept(e.dataTransfer.files[0]); }}
                className={cn("flex h-64 w-full flex-col items-center justify-center rounded-[12px] border-2 border-dashed text-center transition-colors", drag ? "border-accent bg-accent-50" : "border-line hover:bg-canvas")}
              >
                <ImageUp className="mb-2 size-8 text-ocean-700" />
                <span className="font-medium">Drag & drop an image, or click to select</span>
                <span className="text-xs text-muted mt-1">No camera, drone or sensor hardware required</span>
              </button>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                <figure>
                  <figcaption className="mb-1 text-xs font-medium text-muted">Original</figcaption>
                  <img src={file.url} alt={`Uploaded ${file.name}`} className="aspect-[4/3] w-full rounded-[10px] border border-line object-cover" />
                </figure>
                <figure>
                  <figcaption className="mb-1 text-xs font-medium text-muted">Analyzed (sample)</figcaption>
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[10px] border border-line bg-canvas">
                    <img src={file.url} alt="" className="h-full w-full object-cover opacity-90" />
                    {result?.detections.map((d, k) => (
                      <div key={k} className="absolute border-2 border-[#6FA8AD] bg-[#6FA8AD]/10" style={{ left: `${d.box[0]}%`, top: `${d.box[1]}%`, width: `${d.box[2]}%`, height: `${d.box[3]}%` }}>
                        <span className="absolute -top-5 left-0 rounded bg-ocean-900 px-1.5 text-[10px] text-white whitespace-nowrap">{d.label} {(d.confidence * 100).toFixed(0)}%</span>
                      </div>
                    ))}
                    {progress !== null && (
                      <div className="absolute inset-0 grid place-items-center bg-white/70">
                        <div className="w-2/3 text-center text-sm"><Loader2 className="mx-auto mb-2 size-5 animate-spin" />Analyzing… {progress}%<div className="mt-2 h-1.5 rounded-full bg-line"><div className="h-full rounded-full bg-ocean-700 transition-all" style={{ width: `${progress}%` }} /></div></div>
                      </div>
                    )}
                    {!result && progress === null && <div className="absolute inset-0 grid place-items-center text-sm text-muted bg-white/60">Run analysis to see detections</div>}
                  </div>
                </figure>
                <div className="md:col-span-2 flex flex-wrap gap-2">
                  <Button onClick={run} disabled={progress !== null}>Run sample analysis</Button>
                  <Button variant="secondary" onClick={() => { setFile(null); setCurrent(null); }}>Choose another image</Button>
                </div>
              </div>
            )}
            <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => accept(e.target.files?.[0])} />
          </div>
          {result && (
            <div className="border-t border-line p-4">
              <h3 className="mb-2 text-sm font-semibold">Detection results <Badge tone="demo">SAMPLE</Badge></h3>
              <ul className="mb-3 grid gap-1.5 sm:grid-cols-2">
                {result.detections.map((d, k) => <li key={k} className="flex justify-between rounded-md bg-canvas px-3 py-1.5 text-[13px]"><span>{d.label}</span><span className="tabular text-muted">{(d.confidence * 100).toFixed(0)}%</span></li>)}
              </ul>
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-56 flex-1">
                  <label htmlFor="ia-link" className="text-xs text-muted">Link to incident</label>
                  <Select id="ia-link" value={link} onChange={(e) => setLink(e.target.value)} className="h-9 mt-1"><option value="">Do not link</option>{active.map((i) => <option key={i.id} value={i.id}>{i.id} — {i.area}</option>)}</Select>
                </div>
                <Button variant="secondary" onClick={() => { actions.verifyAnalysis(result.id, false, link || undefined); toast("Marked as not confirmed"); }}><X className="size-4" />Reject</Button>
                <Button onClick={() => { actions.verifyAnalysis(result.id, true, link || undefined); toast.success(link ? `Evidence linked to ${link}` : "Detections confirmed"); }}><Check className="size-4" />Confirm (human verified)</Button>
              </div>
            </div>
          )}
        </Card>
        <Card className="flex flex-col">
          <CardHeader title="Evidence history" />
          {data.analyses.length === 0 ? <EmptyState title="No analyses yet" description="Uploaded images analyzed in this session appear here." /> : (
            <ul className="max-h-[560px] overflow-y-auto px-4 pb-4 scrollbar-thin">
              {data.analyses.map((a) => (
                <li key={a.id} className="border-b border-line/70 py-2 text-[13px]">
                  <div className="flex justify-between"><span className="truncate font-medium">{a.fileName}</span><Badge tone={a.verified === null ? "high" : a.verified ? "success" : "neutral"}>{a.verified === null ? "Pending" : a.verified ? "Confirmed" : "Rejected"}</Badge></div>
                  <div className="text-xs text-muted">{fmtTime(a.at)} · {a.detections.length} detections{a.incidentId ? ` · ${a.incidentId}` : ""}</div>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-auto border-t border-line p-3 text-[11px] text-muted">Integration contract: POST /api/v1/ai/image-analysis (provider-independent). Requires an authorised vision provider.</p>
        </Card>
      </div>
    </div>
  );
}
