import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { backendApi } from "@/lib/api";
import { localDemoReply } from "@/lib/demoAssistant";
import { extractReport, type ExtractedReport } from "@/lib/extract";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  channel: "text" | "voice";
  at: string;
  status?: "sending" | "error";
  action?: string | null;
  provider?: string;
  attachment?: { name: string; preview: string };
  location?: { lat: number; lng: number };
}

export interface ReportDraft extends ExtractedReport {
  description: string;
  lat?: number;
  lng?: number;
  hasImage: boolean;
  hasVoice: boolean;
}

interface ConversationCtx {
  messages: ChatMessage[];
  pending: boolean;
  conversationId?: string;
  send: (text: string, channel?: "text" | "voice", extra?: Partial<ChatMessage>) => Promise<ChatMessage | null>;
  retry: (id: string) => void;
  addSystem: (text: string) => void;
  attach: (file: File) => void;
  shareLocation: () => Promise<void>;
  clear: () => void;
  reset: () => void;
  draft: ReportDraft | null;
  buildDraft: () => ReportDraft;
  setDraft: (d: ReportDraft | null) => void;
  panelOpen: boolean;
  setPanelOpen: (o: boolean) => void;
}

const KEY = "jeevansetu.conversation";
const Ctx = createContext<ConversationCtx | null>(null);
const mkId = () => Math.random().toString(36).slice(2, 10);

export function ConversationProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const saved = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { messages: ChatMessage[]; conversationId?: string } | null;
    } catch {
      return null;
    }
  }, []);
  const [messages, setMessages] = useState<ChatMessage[]>(saved?.messages ?? []);
  const [conversationId, setConversationId] = useState<string | undefined>(saved?.conversationId);
  const [pending, setPending] = useState(false);
  const [draft, setDraft] = useState<ReportDraft | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  useEffect(() => {
    // Session-scoped only: conversation content is not persisted beyond this tab.
    sessionStorage.setItem(KEY, JSON.stringify({ messages: messages.map((m) => ({ ...m, attachment: m.attachment ? { ...m.attachment, preview: "" } : undefined })), conversationId }));
  }, [messages, conversationId]);

  const ask = useCallback(
    async (text: string, channel: "text" | "voice") => {
      const lang = i18n.language === "hinglish" ? "en" : i18n.language;
      try {
        const r = await backendApi.chat({ message: text, language: lang, channel, conversation_id: conversationId });
        setConversationId(r.conversation_id);
        return r;
      } catch {
        return localDemoReply(text, lang);
      }
    },
    [conversationId, i18n.language],
  );

  const send: ConversationCtx["send"] = useCallback(
    async (text, channel = "text", extra) => {
      if (!text.trim()) return null;
      const user: ChatMessage = { id: mkId(), role: "user", text, channel, at: new Date().toISOString(), ...extra };
      setMessages((m) => [...m, user]);
      setPending(true);
      try {
        const r = await ask(text, channel);
        const reply: ChatMessage = { id: mkId(), role: "assistant", text: r.reply, channel, at: new Date().toISOString(), action: r.suggested_action, provider: r.provider };
        setMessages((m) => [...m, reply]);
        return reply;
      } catch {
        setMessages((m) => m.map((x) => (x.id === user.id ? { ...x, status: "error" } : x)));
        return null;
      } finally {
        setPending(false);
      }
    },
    [ask],
  );

  const value: ConversationCtx = {
    messages,
    pending,
    conversationId,
    send,
    retry: (id) => {
      const msg = messages.find((m) => m.id === id);
      if (!msg) return;
      setMessages((m) => m.filter((x) => x.id !== id));
      send(msg.text, msg.channel);
    },
    addSystem: (text) => setMessages((m) => [...m, { id: mkId(), role: "system", text, channel: "text", at: new Date().toISOString() }]),
    attach: (file) => {
      const preview = URL.createObjectURL(file);
      setMessages((m) => [...m, { id: mkId(), role: "user", text: `Attached image: ${file.name}`, channel: "text", at: new Date().toISOString(), attachment: { name: file.name, preview } }]);
      setMessages((m) => [...m, { id: mkId(), role: "assistant", text: "Image received. It will be attached to your report as evidence for human review. Image analysis is not connected, so I cannot interpret it.", channel: "text", at: new Date().toISOString(), provider: "demo" }]);
    },
    shareLocation: () =>
      new Promise<void>((resolve) => {
        if (!navigator.geolocation) {
          value.addSystem("Location is not available on this device.");
          return resolve();
        }
        navigator.geolocation.getCurrentPosition(
          (p) => {
            const loc = { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) };
            setMessages((m) => [...m, { id: mkId(), role: "user", text: `Shared location: ${loc.lat}, ${loc.lng}`, channel: "text", at: new Date().toISOString(), location: loc }]);
            resolve();
          },
          () => {
            value.addSystem("Location permission was denied. You can describe your location in text instead.");
            resolve();
          },
          { enableHighAccuracy: true, timeout: 10000 },
        );
      }),
    clear: () => setMessages([]),
    reset: () => {
      setMessages([]);
      setConversationId(undefined);
      setDraft(null);
    },
    draft,
    buildDraft: () => {
      const userText = messages.filter((m) => m.role === "user" && !m.attachment && !m.location).map((m) => m.text).join(". ");
      const loc = [...messages].reverse().find((m) => m.location)?.location;
      return {
        ...extractReport(userText),
        description: userText,
        lat: loc?.lat,
        lng: loc?.lng,
        hasImage: messages.some((m) => m.attachment),
        hasVoice: messages.some((m) => m.channel === "voice" && m.role === "user"),
      };
    },
    setDraft,
    panelOpen,
    setPanelOpen,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useConversation() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useConversation must be used within ConversationProvider");
  return c;
}
