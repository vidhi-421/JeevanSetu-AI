import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Pause, PhoneIncoming, PhoneMissed, PhoneOutgoing, Play, PlugZap, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardHeader, DemoBadge, PageHeader, SearchInput, Select, Stat } from "@/components/ui";
import { VoiceOrb } from "@/components/assistant/VoiceOrb";
import { speak } from "@/components/assistant/speech";
import { IncidentDrawer } from "@/components/incidents/IncidentDrawer";
import { useRegionData, useStore } from "@/data/store";
import { cn, fmtTime, titleCase } from "@/lib/utils";

const dur = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function CallingAgent() {
  const [params] = useSearchParams();
  const { actions } = useStore();
  const { calls, active } = useRegionData();
  const [q, setQ] = useState("");
  const [dir, setDir] = useState("all");
  const [lang, setLang] = useState("all");
  const [sel, setSel] = useState<string | null>(params.get("open") ?? null);
  const [incident, setIncident] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [link, setLink] = useState("");
  const stopRef = useRef(false);

  const list = useMemo(() => calls.filter((c) => (dir === "all" || c.direction === dir) && (lang === "all" || c.language === lang) && (!q || `${c.id} ${c.caller} ${c.extracted.location}`.toLowerCase().includes(q.toLowerCase()))), [calls, dir, lang, q]);
  const call = calls.find((c) => c.id === sel) ?? list[0];
  useEffect(() => { setLink(call?.linkedIncidentId ?? ""); }, [call?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { stopRef.current = true; window.speechSynthesis?.cancel(); }, []);

  // Detect script for browser speech synthesis read-back of simulated transcripts (no real telephony/recording).
  const detectSpeechLang = (text: string) => {
    if (/[\u0A80-\u0AFF]/.test(text)) return "gu-IN";
    if (/[\u0980-\u09FF]/.test(text)) return "bn-IN";
    if (/[\u0A00-\u0A7F]/.test(text)) return "pa-IN";
    if (/[\u0B00-\u0B7F]/.test(text)) return "or-IN";
    if (/[\u0B80-\u0BFF]/.test(text)) return "ta-IN";
    if (/[\u0C00-\u0C7F]/.test(text)) return "te-IN";
    if (/[\u0C80-\u0CFF]/.test(text)) return "kn-IN";
    if (/[\u0D00-\u0D7F]/.test(text)) return "ml-IN";
    if (/[\u0600-\u06FF]/.test(text)) return "ur-IN";
    if (/[\u0900-\u097F]/.test(text)) return "hi-IN";
    return "en-IN";
  };

  // "Audio playback" of the simulated transcript using browser speech synthesis — no real recording exists.
  const play = () => {
    if (!call) return;
    if (playing) { stopRef.current = true; window.speechSynthesis?.cancel(); setPlaying(false); return; }
    stopRef.current = false;
    setPlaying(true);
    const lines = [...call.transcript];
    const next = () => {
      const l = lines.shift();
      if (!l || stopRef.current) return setPlaying(false);
      if (!speak(l.text, detectSpeechLang(l.text), 1, { onEnd: next })) setPlaying(false);
    };
    next();
  };

  return (
    <div className="mx-auto max-w-[1440px]">
      <PageHeader
        title="AI Calling Agent"
        subtitle="Multilingual emergency call intake with human review. All call records below are simulated."
        eyebrow={<DemoBadge>Simulated call records</DemoBadge>}
      />
      <div className="mb-4 grid gap-3 md:grid-cols-[1fr_1fr_1fr_1fr_1.4fr]">
        <Stat label="Calls (24h)" value={calls.length} />
        <Stat label="Needs review" value={calls.filter((c) => !c.reviewed).length} tone="warning" />
        <Stat label="Missed" value={calls.filter((c) => c.status === "MISSED").length} tone="critical" />
        <Stat label="Linked to incidents" value={calls.filter((c) => c.linkedIncidentId).length} />
        <div className="flex items-center gap-3 rounded-[10px] border border-line bg-white px-3.5 py-3">
          <PlugZap className="size-5 text-muted" />
          <div className="text-xs"><div className="font-semibold text-ink">Telephony provider: not connected</div><div className="text-muted">No real calls are placed or received. Configure an authorised provider to enable.</div></div>
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-[380px_1fr_300px]">
        <Card className="flex max-h-[720px] flex-col">
          <div className="space-y-2 border-b border-line p-3">
            <SearchInput value={q} onChange={setQ} placeholder="Search calls" />
            <div className="flex gap-2">
              <Select value={dir} onChange={(e) => setDir(e.target.value)} className="h-9" aria-label="Direction"><option value="all">All directions</option><option value="INBOUND">Incoming</option><option value="OUTBOUND">Outgoing</option></Select>
              <Select value={lang} onChange={(e) => setLang(e.target.value)} className="h-9" aria-label="Language"><option value="all">All languages</option>{[...new Set(calls.map((c) => c.language))].map((l) => <option key={l}>{l}</option>)}</Select>
            </div>
          </div>
          <ul className="flex-1 overflow-y-auto scrollbar-thin">
            {list.map((c) => {
              const Icon = c.status === "MISSED" ? PhoneMissed : c.direction === "INBOUND" ? PhoneIncoming : PhoneOutgoing;
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => setSel(c.id)} className={cn("flex w-full items-center gap-3 border-b border-line/70 px-3 py-2.5 text-left hover:bg-canvas", call?.id === c.id && "bg-accent-50")}>
                    <Icon className={cn("size-4", c.status === "MISSED" ? "text-critical" : "text-ocean-700")} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium">{c.caller} <span className="text-muted font-normal">· {c.language}</span></span>
                      <span className="block truncate text-xs text-muted">{c.extracted.location} · {fmtTime(c.at)} · {dur(c.durationSec)}</span>
                    </span>
                    {!c.reviewed ? <Badge tone="high">Review</Badge> : <Badge tone="success">Reviewed</Badge>}
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
        {call ? (
          <Card>
            <CardHeader title={`Call ${call.id}`} subtitle={`${titleCase(call.direction)} · ${call.language} · ${dur(call.durationSec)} · ${titleCase(call.status)}`} action={<DemoBadge />} />
            <div className="space-y-4 px-4 pb-4">
              <div className="flex items-center gap-3 rounded-[10px] border border-line bg-canvas p-3">
                <Button size="icon" variant={playing ? "danger" : "primary"} onClick={play} aria-label={playing ? "Stop playback" : "Play"}>{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</Button>
                <div className="flex-1">
                  <div className="flex h-8 items-end gap-[3px]" aria-hidden>{Array.from({ length: 48 }, (_, k) => <span key={k} className={cn("w-1 rounded-full bg-accent/60", playing && "animate-pulse")} style={{ height: `${20 + ((k * 37) % 70)}%` }} />)}</div>
                  <div className="mt-1 flex items-center gap-1 text-[11px] text-muted"><Volume2 className="size-3" />Synthesised read-back of the simulated transcript (browser speech). No original recording exists.</div>
                </div>
              </div>
              <section>
                <h3 className="mb-2 text-sm font-semibold">Transcript</h3>
                <ol className="space-y-2">
                  {call.transcript.map((l, k) => (
                    <li key={k} className={cn("max-w-[85%] rounded-[12px] px-3 py-2 text-[13px]", l.speaker === "agent" ? "bg-accent-50" : "ml-auto bg-white border border-line")}>
                      <div className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">{l.speaker === "agent" ? "AI agent" : "Caller"}</div>
                      {l.text}
                    </li>
                  ))}
                </ol>
              </section>
              <section className="grid gap-3 md:grid-cols-2">
                <div className="rounded-[10px] border border-line p-3 text-[13px]">
                  <h3 className="mb-2 text-sm font-semibold">Extracted information <span className="font-normal text-muted">(sample extraction)</span></h3>
                  <dl className="grid grid-cols-2 gap-1.5">
                    <dt className="text-muted">Location</dt><dd>{call.extracted.location ?? "Unknown"}</dd>
                    <dt className="text-muted">People</dt><dd>{call.extracted.people ?? "Unknown"}</dd>
                    <dt className="text-muted">Injuries</dt><dd>{call.extracted.injuries === undefined ? "Unknown" : call.extracted.injuries ? "Yes" : "No"}</dd>
                    <dt className="text-muted">Need</dt><dd>{call.extracted.need ?? "Unknown"}</dd>
                  </dl>
                </div>
                <div className="rounded-[10px] border border-line p-3 text-[13px]">
                  <h3 className="mb-2 text-sm font-semibold">Human review</h3>
                  <label htmlFor="link-inc" className="text-xs text-muted">Linked incident</label>
                  <Select id="link-inc" value={link} onChange={(e) => setLink(e.target.value)} className="mt-1 h-9">
                    <option value="">Not linked</option>
                    {active.map((i) => <option key={i.id} value={i.id}>{i.id} — {i.area}</option>)}
                  </Select>
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" onClick={() => { actions.reviewCall(call.id, link || undefined); toast.success("Call reviewed"); }}><CheckCircle2 className="size-4" />{call.reviewed ? "Update review" : "Mark reviewed"}</Button>
                    {link && <Button size="sm" variant="secondary" onClick={() => setIncident(link)}>Open incident</Button>}
                  </div>
                </div>
              </section>
            </div>
          </Card>
        ) : <Card className="p-8 text-center text-muted">No calls match.</Card>}
        <Card className="flex flex-col items-center p-4 text-center">
          <h3 className="self-start font-heading text-[15px] font-semibold">Agent preview</h3>
          <VoiceOrb state={playing ? "SPEAKING" : "IDLE"} size={220} />
          <p className="text-sm font-medium">“नमस्ते, JeevanSetu AI. आप कहाँ से बोल रहे हैं?”</p>
          <p className="mt-2 text-xs text-muted">The agent collects location, people count, injuries and vulnerability, then hands off to a human reviewer. It never dispatches teams on its own.</p>
        </Card>
      </div>
      <IncidentDrawer id={incident} onClose={() => setIncident(null)} />
    </div>
  );
}
