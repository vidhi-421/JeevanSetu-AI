import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ClipboardList, Expand, Headset, ImagePlus, Loader2, MapPin, Mic, Minimize2, Minus, Plus, RotateCcw, Send, Siren, Trash2, X, AudioLines } from "lucide-react";
import { Badge, Button, Tip } from "@/components/ui";
import { LanguageSelector } from "@/components/layout/LanguageSelector";
import { BrandMark } from "@/components/layout/Brand";
import { languageByCode } from "@/i18n/languages";
import { useSession } from "@/lib/session";
import { useStore } from "@/data/store";
import { cn } from "@/lib/utils";
import { useConversation } from "./ConversationContext";
import { useSpeechRecognition } from "./speech";

const SUGGESTIONS = [
  "मेरे घर में पानी भर गया है, मुझे मदद चाहिए।",
  "How can I report a flood emergency?",
  "Where is the nearest relief shelter?",
  "What is the status of my emergency report?",
  "मुझे हिंदी में जानकारी चाहिए।",
  "How can I contact emergency services?",
  "What should I do if I am trapped?",
];

export function ChatPanel({ variant, onClose, onMinimize }: { variant: "floating" | "page"; onClose?: () => void; onMinimize?: () => void }) {
  const { t, i18n } = useTranslation();
  const conv = useConversation();
  const { session } = useSession();
  const { data } = useStore();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [fullscreen, setFullscreen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lang = languageByCode(i18n.language);
  const rec = useSpeechRecognition(lang.speech ?? "en-IN");
  const base = session?.role === "CITIZEN" ? "/citizen" : session?.role === "RESCUE_TEAM" ? "/rescue" : "/admin";

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [conv.messages.length, conv.pending]);

  const submit = (msg = text) => {
    if (!msg.trim() || conv.pending) return;
    conv.send(msg.trim(), "text");
    setText("");
  };
  const act = (action: string) => {
    if (action === "prepare_report") conv.setDraft(conv.buildDraft());
    if (action === "open_shelters") navigate(session?.role === "CITIZEN" ? "/citizen/shelters" : "/admin/resources?tab=shelters");
    if (action === "open_reports") navigate(session?.role === "CITIZEN" ? "/citizen/reports" : "/admin/incidents");
  };

  const shell = cn(
    "flex flex-col bg-white",
    variant === "floating" && !fullscreen && "h-[min(640px,calc(100dvh-110px))] w-[min(400px,calc(100vw-24px))] rounded-[14px] border border-line shadow-pop",
    variant === "floating" && fullscreen && "fixed inset-2 sm:inset-6 z-[950] rounded-[14px] border border-line shadow-pop",
    variant === "page" && "h-full rounded-[12px] border border-line shadow-card",
  );

  return (
    <section className={shell} aria-label={t("chat.title")}>
      <header className="flex items-center gap-2.5 rounded-t-[14px] sidebar-gradient px-4 py-3 text-white">
        <span className="grid size-9 place-items-center rounded-full bg-white/10 ring-1 ring-white/15"><BrandMark className="h-6 w-7" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-[14.5px] font-semibold leading-tight">{t("chat.title")}</h2>
          <p className="text-[11px] text-sidebar-text/70 truncate">
            {conv.llmConnected
              ? `Multilingual AI (${conv.llmProvider}) · auto-detect`
              : lang.chat === "demo"
                ? "Demonstration assistant (fallback)"
                : `${lang.english}: fallback mode`}
          </p>
        </div>
        <LanguageSelector compact variant="dark" />
        {variant === "floating" && (
          <>
            <Tip content={fullscreen ? "Exit fullscreen" : "Fullscreen"}><button type="button" onClick={() => setFullscreen((f) => !f)} className="rounded-md p-1.5 hover:bg-white/10" aria-label="Toggle fullscreen">{fullscreen ? <Minimize2 className="size-4" /> : <Expand className="size-4" />}</button></Tip>
            <Tip content="Minimize"><button type="button" onClick={onMinimize} className="rounded-md p-1.5 hover:bg-white/10" aria-label="Minimize"><Minus className="size-4" /></button></Tip>
            <Tip content={t("common.close")}><button type="button" onClick={onClose} className="rounded-md p-1.5 hover:bg-white/10" aria-label={t("common.close")}><X className="size-4" /></button></Tip>
          </>
        )}
      </header>
      <div className="flex items-center gap-1 border-b border-line px-2 py-1.5 overflow-x-auto scrollbar-thin">
        <Button size="xs" variant="ghost" onClick={conv.reset}><Plus className="size-3.5" />{t("chat.newChat")}</Button>
        <Button size="xs" variant="ghost" onClick={conv.clear}><Trash2 className="size-3.5" />{t("chat.clear")}</Button>
        <Button size="xs" variant="ghost" onClick={() => navigate(`${base}/voice`)}><AudioLines className="size-3.5" />{t("chat.toVoice")}</Button>
        <Button size="xs" variant="ghost" onClick={() => conv.addSystem("Human assistance requested. In this demonstration no operator is connected — please call 112 or 1078 (NDMA) for immediate help.")}><Headset className="size-3.5" />{t("chat.human")}</Button>
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto scrollbar-thin px-3 py-3 space-y-3 bg-canvas/50" aria-live="polite">
        <div className="rounded-[10px] border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-900">
          {conv.llmConnected
            ? `Multilingual AI (${conv.llmProvider} · free tier) — human-supervised guidance.`
            : `${t("chat.demoLabel")}.`}{" "}
          {t("common.notEmergencyService")}
        </div>
        {conv.messages.length === 0 && (
          <div className="px-1 pt-2">
            <p className="text-sm text-ink">{i18n.language === "hi" ? "नमस्ते! मैं आपकी कैसे मदद कर सकता हूँ?" : "Hello! How can I help you?"}</p>
            {data.settings.chatbot.suggestions && (
              <div className="mt-3">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">{t("chat.suggestions")}</div>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => submit(s)} className="rounded-full border border-line bg-white px-3 py-1.5 text-left text-[12.5px] hover:border-accent hover:bg-accent-50">{s}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {conv.messages.map((m) =>
          m.role === "system" ? (
            <p key={m.id} className="mx-auto max-w-[90%] rounded-md bg-white px-3 py-1.5 text-center text-[11.5px] text-muted border border-line">{m.text}</p>
          ) : (
            <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div dir={languageByCode(m.detectedLanguage ?? i18n.language).rtl ? "rtl" : "auto"} className={cn("max-w-[85%] rounded-[14px] px-3.5 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-line break-words [overflow-wrap:anywhere]", m.role === "user" ? "rounded-br-[4px] bg-ocean-800 text-white" : "rounded-bl-[4px] bg-white border border-line text-ink")}>
                {m.attachment?.preview && <img src={m.attachment.preview} alt={m.attachment.name} className="mb-2 max-h-40 rounded-md" />}
                {m.location && <MapPin className="mb-1 inline size-3.5 mr-1" />}
                {m.text}
                <div className={cn("mt-1 flex items-center gap-2 text-[10.5px]", m.role === "user" ? "text-white/60" : "text-muted")}>
                  {m.channel === "voice" && <Mic className="size-3" />}
                  {new Date(m.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                  {m.provider && <span>· {m.provider.includes("demo") ? "demo fallback" : m.provider}</span>}
                  {m.detectedLanguage && <span>· {m.detectedLanguage}{m.isMixed ? " (mixed)" : ""}{m.languageSupport === "limited" ? " · limited" : m.languageSupport === "fallback" && m.role === "assistant" ? " · fallback" : ""}</span>}
                  {m.status === "error" && (
                    <button type="button" onClick={() => conv.retry(m.id)} className="inline-flex items-center gap-1 text-red-200 underline"><RotateCcw className="size-3" />{t("common.retry")}</button>
                  )}
                </div>
                {m.action === "prepare_report" && (
                  <Button size="xs" variant="danger" className="mt-2" onClick={() => act("prepare_report")}><ClipboardList className="size-3.5" />{t("chat.prepareReport")}</Button>
                )}
                {m.action === "open_shelters" && <Button size="xs" variant="subtle" className="mt-2" onClick={() => act("open_shelters")}>Open relief shelters</Button>}
                {m.action === "open_reports" && <Button size="xs" variant="subtle" className="mt-2" onClick={() => act("open_reports")}>Open my reports</Button>}
              </div>
            </div>
          ),
        )}
        {conv.pending && (
          <div className="flex items-center gap-1.5 pl-1 text-muted" aria-label="Assistant is typing">
            {[0, 1, 2].map((i) => <span key={i} className="size-1.5 rounded-full bg-accent animate-bounce" style={{ animationDelay: `${i * 120}ms` }} />)}
          </div>
        )}
        {rec.interim && <p className="text-right text-[13px] italic text-muted">{rec.interim}…</p>}
      </div>

      <div className="border-t border-line p-2.5">
        <div className="mb-2 flex gap-1.5 overflow-x-auto scrollbar-thin">
          <Button size="xs" variant="outlineDanger" onClick={() => (conv.messages.some((m) => m.role === "user") ? conv.setDraft(conv.buildDraft()) : navigate(session?.role === "CITIZEN" ? "/citizen/report" : "/admin/incidents?create=1"))}>
            <Siren className="size-3.5" /> {t("nav.report")}
          </Button>
          <Button size="xs" variant="secondary" onClick={() => conv.shareLocation()}><MapPin className="size-3.5" />{t("chat.shareLocation")}</Button>
          <Button size="xs" variant="secondary" onClick={() => fileRef.current?.click()}><ImagePlus className="size-3.5" />{t("chat.attach")}</Button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) conv.attach(f); e.target.value = ""; }} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex items-end gap-2">
          <label htmlFor={`chat-input-${variant}`} className="sr-only">{t("chat.placeholder")}</label>
          <textarea
            id={`chat-input-${variant}`}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
            placeholder={t("chat.placeholder")}
            lang={i18n.language}
            dir={lang.rtl ? "rtl" : "auto"}
            className="max-h-28 min-h-10 flex-1 resize-none rounded-[10px] border border-line px-3 py-2.5 text-sm focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/20"
          />
          <Tip content={rec.error === "unsupported" ? "Speech recognition is not supported in this browser" : rec.listening ? "Stop" : "Speak"}>
            <button
              type="button"
              aria-label="Voice input"
              aria-pressed={rec.listening}
              disabled={rec.error === "unsupported"}
              onClick={() => (rec.listening ? rec.stop() : rec.start((txt) => conv.send(txt, "voice")))}
              className={cn("grid size-10 shrink-0 place-items-center rounded-[10px] border border-line hover:bg-canvas disabled:opacity-40", rec.listening && "border-critical bg-red-50 text-critical")}
            >
              <Mic className="size-4" />
            </button>
          </Tip>
          <Button type="submit" size="icon" className="size-10 shrink-0" aria-label={t("chat.send")} disabled={!text.trim() || conv.pending}>
            {conv.pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          </Button>
        </form>
        {rec.error && rec.error !== "unsupported" && <p className="mt-1 text-[11px] text-critical">Microphone: {rec.error === "permission" ? "permission denied" : rec.error}. You can type instead.</p>}
        <div className="mt-1.5 flex items-center gap-2 text-[10.5px] text-muted">
          <Badge tone={conv.llmConnected ? "success" : "demo"} className="text-[9.5px]">{conv.llmConnected ? "FREE TIER AI" : "DEMO"}</Badge>
          {conv.llmConnected
            ? `${conv.llmProvider} · auto-detects language; falls back to demo if unavailable.`
            : "Responses are deterministic; no paid AI provider is called."}
        </div>
      </div>
    </section>
  );
}
