import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/ui";
import { VoiceAssistantView } from "@/components/assistant/VoiceAssistantView";

export default function Voice() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-[1300px]">
      <PageHeader title={t("voice.title")} subtitle={t("voice.greeting")} />
      <VoiceAssistantView />
    </div>
  );
}
