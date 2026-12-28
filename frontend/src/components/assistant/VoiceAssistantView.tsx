import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { BookOpen, ClipboardList, Headset, Keyboard, LifeBuoy, Mic, MicOff, Pause, Play, PhoneOff, RotateCcw, Siren, Square, Languages, MessageSquareText, Search } from "lucide-react";
import { Badge, Button, Card, Segmented, Tip } from "@/components/ui";
import { LanguageSelector, CapabilityChips } from "@/components/layout/LanguageSelector";
import { languageByCode } from "@/i18n/languages";
import { useOnline } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { useStore } from "@/data/store";
import { cn } from "@/lib/utils";
import { useConversation } from "./ConversationContext";
import { speak, speechRecognitionSupported, speechSynthesisSupported, useMicLevel, useSpeechRecognition } from "./speech";
import { VoiceOrb, type OrbState } from "./VoiceOrb";

export function VoiceAssistantView() {
  const { t, i18n } = useTranslation();
  const conv = useConversation();
  const online = useOnline();
  const navigate = useNavigate();
  const { session } = useSession();
  const { data, actions } = useStore();
  const lang = languageByCode(i18n.language);
  const rec = useSpeechRecognition(lang.speech ?? "en-IN");
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [showKeyboard, setShowKeyboard] = useState(!speechRecognitionSupported());
  const [rate, setRate] = useState(data.settings.voice.rate);
  const { level, denied } = useMicLevel(rec.listening && !muted);
  const lastReply = useRef<string>("");
  const base = session?.role === "CITIZEN" ? "/citizen" : session?.role === "RESCUE_TEAM" ? "/rescue" : "/admin";
  const voiceMsgs = conv.messages.filter((m) => m.role !== "system");
  const greeting = t("voice.greeting");

  const state: OrbState = !online ? "OFFLINE" : error || rec.error === "permission" || denied ? "ERROR" : muted ? "MUTED" : paused ? "PAUSED" : rec.listening ? "LISTENING" : conv.pending ? "PROCESSING" : speaking ? "SPEAKING" : "IDLE";

  const say = useCallback(
    (text: string) => {
      lastReply.current = text;
      if (!data.settings.voice.autoSpeak || muted || !speechSynthesisSupported()) return;
      speak(text, lang.speech ?? "en-IN", rate, { onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false), onBoundary: () => (level.current = 0.6 + Math.random() * 0.4) });
    },
    [data.settings.voice.autoSpeak, muted, lang.speech, rate, level],
  );

  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  useEffect(() => {
    if (rec.error && rec.error !== "unsupported" && rec.error !== "no-speech" && rec.error !== "aborted") setError(rec.error);
  }, [rec.error]);

  const handleUtterance = async (text: string, channel: "voice" | "text" = "voice") => {
    setError(null);
    const reply = await conv.send(text, channel);
    if (reply) say(reply.text);
    else setError("network");
  };

  const toggleMic = () => {
    if (muted || paused) return;
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    if (rec.listening) rec.stop();
    else rec.start((txt) => handleUtterance(txt));
  };

  const quick = [
    { icon: Siren, label: "Report Flood Emergency", run: () => (conv.messages.some((m) => m.role === "user") ? conv.setDraft(conv.buildDraft()) : handleUtterance(i18n.language === "hi" ? "मुझे बाढ़ आपातकाल की रिपोर्ट करनी है" : "I want to report a flood emergency", "text")) },
    { icon: LifeBuoy, label: "Find Nearby Relief Shelter", run: () => handleUtterance(i18n.language === "hi" ? "नज़दीकी राहत शिविर कहाँ है?" : "Where is the nearest relief shelter?", "text") },
    { icon: Search, label: "Track My Emergency Report", run: () => handleUtterance(i18n.language === "hi" ? "मेरी रिपोर्ट की स्थिति क्या है?" : "What is the status of my report?", "text") },
    { icon: Headset, label: "Request Rescue Assistance", run: () => handleUtterance(i18n.language === "hi" ? "मैं फंसा हुआ हूँ, मदद चाहिए" : "I am trapped and need rescue help", "text") },
    { icon: BookOpen, label: "View Safety Guidelines", run: () => navigate(session?.role === "CITIZEN" ? "/citizen/safety" : "/safety") },
    { icon: MessageSquareText, label: "Switch to Text", run: () => navigate(`${base}/assistant`) },
  ];

  const status = { IDLE: t("voice.idle"), LISTENING: t("voice.listening"), PROCESSING: t("voice.processing"), SPEAKING: t("voice.speaking"), PAUSED: t("voice.paused"), MUTED: t("voice.muted"), ERROR: t("voice.error"), OFFLINE: t("voice.offlineState") }[state];
  const ctl = "grid size-12 place-items-center rounded-full border border-line bg-white text-ink shadow-card hover:bg-canvas disabled:opacity-40";

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
      <Card className="relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(111,168,173,0.16),transparent_60%)]" aria-hidden />
        <div className="relative flex items-center justify-between gap-2 px-4 pt-4">
          <div className="flex items-center gap-2">
            <Badge tone="demo">Demonstration · browser speech</Badge>
            <span className="hidden md:inline"><CapabilityChips lang={lang} /></span>
          </div>
          <LanguageSelector variant="inline" />
        </div>
        <div className="relative flex flex-col items-center px-4 pb-6 pt-2">
          <VoiceOrb state={state} level={level} size={Math.min(320, typeof window !== "undefined" ? window.innerWidth - 80 : 320)} />
          <div className="-mt-2 text-center" aria-live="polite">
            <div className={cn("inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[13px] font-medium", state === "ERROR" ? "border-red-200 bg-red-50 text-critical" : "border-line bg-white text-ink")}>
              <span className={cn("size-2 rounded-full", state === "LISTENING" ? "bg-critical animate-pulse" : state === "SPEAKING" ? "bg-accent animate-pulse" : state === "OFFLINE" || state === "MUTED" ? "bg-slate-400" : "bg-success")} />
              {status}
            </div>
            <p className="mt-3 max-w-xl font-heading text-lg md:text-xl text-ink" lang={i18n.language}>
              {rec.interim || (voiceMsgs.length ? voiceMsgs[voiceMsgs.length - 1].text : greeting)}
            </p>
            {state === "ERROR" && (
              <div className="mt-2 text-sm text-critical">
                {rec.error === "permission" || denied ? "Microphone permission denied. Allow microphone access or type instead." : error === "network" ? "Could not reach the assistant." : "Voice input failed."}{" "}
                <button type="button" className="underline" onClick={() => { setError(null); rec.setError(null); }}>{t("common.retry")}</button>
              </div>
            )}
            {state === "OFFLINE" && <Button className="mt-3" variant="danger" onClick={() => navigate(session?.role === "CITIZEN" ? "/citizen/report" : "/admin/incidents?create=1")}>Use text emergency report</Button>}
            {!speechRecognitionSupported() && <p className="mt-2 text-xs text-muted">Speech recognition is not supported in this browser — use the keyboard input below.</p>}
            {speechRecognitionSupported() && !lang.speech && <p className="mt-2 text-xs text-warning">Browser speech locale unavailable for {lang.english} — using en-IN fallback or type below.</p>}
          </div>

          <div className="mt-6 flex items-center gap-3">
            <Tip content={muted ? t("voice.unmute") : t("voice.mute")}>
              <button type="button" className={ctl} onClick={() => { setMuted((m) => !m); rec.abort(); window.speechSynthesis?.cancel(); }} aria-pressed={muted} aria-label={muted ? t("voice.unmute") : t("voice.mute")}>
                {muted ? <MicOff className="size-5 text-critical" /> : <Mic className="size-5" />}
              </button>
            </Tip>
            <Tip content={paused ? "Resume" : "Pause"}>
              <button type="button" className={ctl} onClick={() => { const p = !paused; setPaused(p); if (p) { rec.abort(); window.speechSynthesis?.pause(); } else window.speechSynthesis?.resume(); }} aria-label={paused ? "Resume" : "Pause"}>
                {paused ? <Play className="size-5" /> : <Pause className="size-5" />}
              </button>
            </Tip>
            <button
              type="button"
              onClick={toggleMic}
              disabled={!speechRecognitionSupported() || muted || paused || !online}
              className={cn("grid size-[72px] place-items-center rounded-full text-white shadow-pop transition-transform active:scale-95 disabled:opacity-50", rec.listening ? "bg-critical" : "sidebar-gradient")}
              aria-label={rec.listening ? t("voice.stop") : t("voice.talk")}
            >
              {rec.listening ? <Square className="size-6" /> : <Mic className="size-7" />}
            </button>
            <Tip content={t("voice.replay")}>
              <button type="button" className={ctl} disabled={!lastReply.current} onClick={() => speak(lastReply.current, lang.speech ?? "en-IN", rate, { onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false) })} aria-label={t("voice.replay")}>
                <RotateCcw className="size-5" />
              </button>
            </Tip>
            <Tip content={t("voice.end")}>
              <button type="button" className={cn(ctl, "text-critical")} onClick={() => { rec.abort(); window.speechSynthesis?.cancel(); setSpeaking(false); conv.reset(); }} aria-label={t("voice.end")}>
                <PhoneOff className="size-5" />
              </button>
            </Tip>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-muted">
            <span>Speech speed</span>
            <Segmented size="sm" value={String(rate)} onChange={(v) => { setRate(+v); actions.updateSettings({ voice: { ...data.settings.voice, rate: +v } }); }} options={["0.8", "1", "1.2"].map((v) => ({ value: v, label: `${v}×` }))} />
            <button type="button" className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-canvas" onClick={() => setShowKeyboard((s) => !s)}>
              <Keyboard className="size-3.5" /> {t("voice.typeInstead")}
            </button>
          </div>
          {showKeyboard && (
            <form className="mt-3 flex w-full max-w-lg gap-2" onSubmit={(e) => { e.preventDefault(); if (typed.trim() && !conv.pending) { handleUtterance(typed.trim(), "text"); setTyped(""); } }}>
              <input value={typed} onChange={(e) => setTyped(e.target.value)} lang={i18n.language} dir={lang.rtl ? "rtl" : "auto"} placeholder={t("chat.placeholder")} aria-label={t("chat.placeholder")} className="h-11 flex-1 rounded-[10px] border border-line px-3 text-sm focus:outline-none focus:border-accent" />
              <Button type="submit" size="lg" className="h-11" disabled={!typed.trim() || conv.pending}>{t("chat.send")}</Button>
            </form>
          )}
        </div>
        <div className="relative grid grid-cols-2 gap-2 border-t border-line bg-canvas/60 p-3 md:grid-cols-3">
          {quick.map((q) => (
            <button key={q.label} type="button" onClick={q.run} className="flex items-center gap-2 rounded-[10px] border border-line bg-white px-3 py-2.5 text-left text-[13px] font-medium hover:border-accent hover:bg-accent-50">
              <q.icon className="size-4 shrink-0 text-ocean-700" /> {q.label}
            </button>
          ))}
          <div className="col-span-2 md:col-span-3 flex items-center gap-2 text-[11px] text-muted"><Languages className="size-3.5" />Change language using the selector above. {t("common.notEmergencyService")}</div>
        </div>
      </Card>

      <Card className="flex max-h-[760px] flex-col">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-heading text-[15px] font-semibold">Conversation & transcript</h2>
          <Button size="xs" variant="secondary" onClick={() => conv.setDraft(conv.buildDraft())} disabled={!conv.messages.some((m) => m.role === "user")}>
            <ClipboardList className="size-3.5" /> Report preview
          </Button>
        </div>
        <ol className="flex-1 space-y-2.5 overflow-y-auto p-4 scrollbar-thin">
          {conv.messages.length === 0 && <li className="text-sm text-muted">Transcripts of what you say and the assistant's replies appear here. They are shared with the text chatbot.</li>}
          {conv.messages.map((m) => (
            <li key={m.id} className={cn("rounded-[10px] px-3 py-2 text-[13px]", m.role === "user" ? "bg-accent-50" : m.role === "system" ? "text-muted text-xs" : "border border-line bg-white")}>
              <div className="mb-0.5 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted">
                {m.role === "user" ? "You" : m.role === "assistant" ? "JeevanSetu" : "System"} {m.channel === "voice" && <Mic className="size-3" />}
              </div>
              {m.text}
              {m.role === "assistant" && speechSynthesisSupported() && (
                <button type="button" disabled={muted} className="ml-2 text-[11px] text-ocean-700 hover:underline disabled:opacity-40" onClick={() => speak(m.text, lang.speech ?? "en-IN", rate, { onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false) })}>
                  ▶ play
                </button>
              )}
            </li>
          ))}
        </ol>
        <p className="border-t border-line px-4 py-2 text-[11px] text-muted">Workflow: Speak → Transcribe → Extract → Review → Confirm → Create incident. Voice input never submits a report automatically.</p>
      </Card>
    </div>
  );
}
