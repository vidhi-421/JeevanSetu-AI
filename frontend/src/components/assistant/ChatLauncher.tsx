import { AnimatePresence, motion } from "motion/react";
import { MessageSquareText } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChatPanel } from "./ChatPanel";
import { useConversation } from "./ConversationContext";

export function ChatLauncher() {
  const { t } = useTranslation();
  const { panelOpen, setPanelOpen, messages } = useConversation();
  const { pathname } = useLocation();
  // Hidden where the full assistant/voice workspace or the emergency form already occupies the screen.
  if (/\/(assistant|voice|report)$/.test(pathname)) return null;
  const unreadHint = messages.length > 0;

  return (
    <div className="fixed bottom-4 right-4 z-[800] flex flex-col items-end gap-3 print:hidden">
      <AnimatePresence>
        {panelOpen && (
          <motion.div initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.98 }} transition={{ duration: 0.18 }}>
            <ChatPanel variant="floating" onClose={() => setPanelOpen(false)} onMinimize={() => setPanelOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>
      {!panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="group relative flex h-12 items-center gap-2 rounded-full sidebar-gradient pl-3.5 pr-4 text-white shadow-pop ring-1 ring-white/10 hover:brightness-110"
          aria-label={`Open ${t("chat.title")}`}
        >
          <MessageSquareText className="size-5" />
          <span className="hidden sm:inline text-[13px] font-medium">{t("nav.assistant")}</span>
          {unreadHint && <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full bg-accent ring-2 ring-white" />}
        </button>
      )}
    </div>
  );
}
