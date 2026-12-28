import { PageHeader, Badge } from "@/components/ui";
import { ChatPanel } from "@/components/assistant/ChatPanel";
import { useConversation } from "@/components/assistant/ConversationContext";
import { useTranslation } from "react-i18next";

export default function Assistant() {
  const { t } = useTranslation();
  const { llmConnected, llmProvider } = useConversation();
  return (
    <div className="mx-auto max-w-[1000px]">
      <PageHeader
        title={t("chat.title")}
        subtitle="Multilingual flood-safety guidance, report preparation and navigation help. Shares its conversation with the voice assistant."
        eyebrow={<Badge tone={llmConnected ? "success" : "demo"}>{llmConnected ? `Multilingual AI (${llmProvider})` : "Deterministic demonstration responses"}</Badge>}
      />
      <div className="h-[calc(100dvh-230px)] min-h-[520px]"><ChatPanel variant="page" /></div>
    </div>
  );
}
