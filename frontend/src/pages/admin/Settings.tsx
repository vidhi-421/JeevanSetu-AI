import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, CircleSlash, Download, Save, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardHeader, Field, Input, PageHeader, Switch } from "@/components/ui";
import { LanguageSelector, CapabilityChips } from "@/components/layout/LanguageSelector";
import { useInstallPrompt } from "@/components/layout/SystemBanners";
import { languageByCode } from "@/i18n/languages";
import { backendApi } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useStore } from "@/data/store";
import type { Settings as S } from "@/data/types";

export default function SettingsPage() {
  const { i18n } = useTranslation();
  const { data, actions } = useStore();
  const { session, backendStatus, signOut } = useSession();
  const [draft, setDraft] = useState<S>(data.settings);
  const install = useInstallPrompt();
  const caps = useQuery({ queryKey: ["capabilities"], queryFn: backendApi.capabilities, retry: false });
  useEffect(() => setDraft(data.settings), [data.settings]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(data.settings);
  const set = <K extends keyof S>(k: K, v: Partial<S[K]>) => setDraft((d) => ({ ...d, [k]: { ...d[k], ...v } }));
  const isAdmin = session?.role === "ADMIN";

  const save = async () => {
    actions.updateSettings(draft);
    if (session?.backend) await backendApi.updateMe({ full_name: isAdmin ? undefined : draft.profile.name, preferred_language: ["en", "hi", "ta"].includes(i18n.language) ? i18n.language : undefined }).catch(() => undefined);
    toast.success("Settings saved");
  };

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader title="Settings" subtitle="Profile, language, notifications, accessibility, assistants, privacy and integrations."
        actions={<><Button variant="secondary" disabled={!dirty} onClick={() => setDraft(data.settings)}><Undo2 className="size-4" />Reset</Button><Button disabled={!dirty} onClick={save}><Save className="size-4" />Save changes</Button></>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader title="Profile" subtitle={session?.backend ? "Signed in with a backend session" : "Local demonstration session"} />
          <div className="grid gap-3 px-4 pb-4 md:grid-cols-2">
            <Field label="Full name" htmlFor="p-n"><Input id="p-n" value={isAdmin ? draft.profile.name : session?.name ?? ""} disabled={!isAdmin} onChange={(e) => set("profile", { name: e.target.value })} /></Field>
            <Field label="Designation" htmlFor="p-d"><Input id="p-d" value={draft.profile.designation} disabled={!isAdmin} onChange={(e) => set("profile", { designation: e.target.value })} /></Field>
            <Field label="Email" htmlFor="p-e" hint="Demo accounts use reserved example.com addresses"><Input id="p-e" value={session?.email ?? draft.profile.email} disabled /></Field>
            <Field label="Phone" htmlFor="p-p"><Input id="p-p" value={draft.profile.phone} onChange={(e) => set("profile", { phone: e.target.value })} /></Field>
          </div>
        </Card>
        <Card>
          <CardHeader title="Language preferences" subtitle="Applies to interface, chatbot and voice assistant" />
          <div className="space-y-3 px-4 pb-4">
            <LanguageSelector variant="inline" />
            <CapabilityChips lang={languageByCode(i18n.language)} />
            <p className="text-xs text-muted">Language changes apply immediately and persist across visits.</p>
          </div>
        </Card>
        <Card>
          <CardHeader title="Notifications" subtitle="In-app only — no SMS or push provider configured" />
          <div className="divide-y divide-line px-4">
            <Switch id="n-i" label="New incidents" checked={draft.notifications.incidents} onCheckedChange={(v) => set("notifications", { incidents: v })} />
            <Switch id="n-a" label="Assignments & missions" checked={draft.notifications.assignments} onCheckedChange={(v) => set("notifications", { assignments: v })} />
            <Switch id="n-r" label="Resource alerts" checked={draft.notifications.resources} onCheckedChange={(v) => set("notifications", { resources: v })} />
            <Switch id="n-f" label="Incident fusion" checked={draft.notifications.fusion} onCheckedChange={(v) => set("notifications", { fusion: v })} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Accessibility" />
          <div className="divide-y divide-line px-4">
            <Switch id="a-m" label="Reduce motion" description="Minimises animation, including the voice orb" checked={draft.accessibility.reduceMotion} onCheckedChange={(v) => set("accessibility", { reduceMotion: v })} />
            <Switch id="a-t" label="Larger text" checked={draft.accessibility.largeText} onCheckedChange={(v) => set("accessibility", { largeText: v })} />
            <Switch id="a-c" label="Higher contrast borders and secondary text" checked={draft.accessibility.highContrast} onCheckedChange={(v) => set("accessibility", { highContrast: v })} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Chatbot & voice assistant" />
          <div className="divide-y divide-line px-4">
            <Switch id="c-s" label="Show suggested questions" checked={draft.chatbot.suggestions} onCheckedChange={(v) => set("chatbot", { suggestions: v })} />
            <Switch id="v-a" label="Speak assistant replies aloud" description="Uses browser speech synthesis where available" checked={draft.voice.autoSpeak} onCheckedChange={(v) => set("voice", { autoSpeak: v })} />
            <div className="flex items-center justify-between py-3 text-sm"><span>Speech speed</span><input type="range" min={0.7} max={1.3} step={0.1} value={draft.voice.rate} onChange={(e) => set("voice", { rate: +e.target.value })} aria-label="Speech speed" className="accent-[#1D444E]" /><span className="w-10 tabular">{draft.voice.rate.toFixed(1)}×</span></div>
          </div>
        </Card>
        <Card>
          <CardHeader title="Privacy" />
          <div className="divide-y divide-line px-4">
            <Switch id="pr-l" label="Allow location sharing prompts" checked={draft.privacy.shareLocation} onCheckedChange={(v) => set("privacy", { shareLocation: v })} />
            <Switch id="pr-d" label="Keep encrypted offline drafts" description="Drafts expire after 72 hours" checked={draft.privacy.storeDrafts} onCheckedChange={(v) => set("privacy", { storeDrafts: v })} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Integration status" subtitle="Honest connection state — nothing is shown as connected unless it is" />
          <ul className="space-y-1.5 px-4 pb-4 text-[13px]">
            <li className="flex items-center justify-between"><span>Backend API</span>{backendStatus === "connected" ? <Badge tone="success"><CheckCircle2 className="size-3" />Connected</Badge> : <Badge tone="neutral"><CircleSlash className="size-3" />{backendStatus}</Badge>}</li>
            {caps.data ? Object.entries(caps.data).map(([k, v]) => (
              <li key={k} className="flex items-center justify-between"><span className="capitalize">{k.replace(/_/g, " ")}</span><Badge tone={v.connected ? "success" : "neutral"}>{v.connected ? "Connected" : v.provider ? `${v.provider} (not live)` : "Not configured"}</Badge></li>
            )) : <li className="text-muted">AI provider status unavailable (backend offline).</li>}
            <li className="flex items-center justify-between"><span>Map tiles</span><Badge tone="success">OpenStreetMap</Badge></li>
          </ul>
        </Card>
        <Card>
          <CardHeader title="Install app (PWA)" />
          <div className="px-4 pb-4 text-[13px]">
            {install.installed ? <Badge tone="success">Installed</Badge> : install.available ? <Button onClick={install.install}><Download className="size-4" />Install JeevanSetu AI</Button> : <p className="text-muted">Install prompt not available in this browser context. Use the browser menu → “Install app” / “Add to Home Screen”.</p>}
          </div>
        </Card>
        <Card>
          <CardHeader title="Account" />
          <div className="flex flex-wrap gap-2 px-4 pb-4">
            <Button variant="secondary" onClick={() => { actions.resetDemo(); toast.success("Demonstration data reset"); }}>Reset demo data</Button>
            <Button variant="outlineDanger" onClick={() => signOut()}>Sign out</Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
