import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { Download, RefreshCw, WifiOff, X } from "lucide-react";
import { toast } from "sonner";
import { useOnline } from "@/lib/hooks";
import { Button } from "@/components/ui";
import { syncDrafts } from "@/offline/sync";
import { useStore } from "@/data/store";
import { listDrafts, readDraft } from "@/offline/drafts";

export function OfflineBanner() {
  const online = useOnline();
  const { actions, regionId } = useStore();
  useEffect(() => {
    if (!online) return;
    // Automatic synchronisation when connectivity returns.
    syncDrafts(async (draft, backendId) => {
      const p = await readDraft(draft).catch(() => null);
      if (p) actions.createIncident({ ...p, regionId, category: p.category as never, source: "offline-sync", backendId, simulated: false });
      toast.success("Offline report submitted", { description: `Backend confirmed receipt (${backendId.slice(0, 8)}).` });
    });
  }, [online]); // eslint-disable-line react-hooks/exhaustive-deps
  if (online) return null;
  return (
    <div role="status" className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[13px] text-amber-900">
      <WifiOff className="size-4 shrink-0" />
      You are offline. Emergency reports are saved encrypted on this device and sent when you reconnect — they have not reached responders yet. In immediate danger call 112.
    </div>
  );
}

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BIP | null = null;
const installListeners = new Set<() => void>();
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e as BIP;
  installListeners.forEach((f) => f());
});

export function useInstallPrompt() {
  const [available, setAvailable] = useState(!!deferred);
  const [installed, setInstalled] = useState(window.matchMedia("(display-mode: standalone)").matches);
  useEffect(() => {
    const f = () => setAvailable(!!deferred);
    installListeners.add(f);
    const onInstalled = () => setInstalled(true);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      installListeners.delete(f);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return {
    available,
    installed,
    install: async () => {
      if (!deferred) return false;
      await deferred.prompt();
      const choice = await deferred.userChoice;
      deferred = null;
      setAvailable(false);
      return choice.outcome === "accepted";
    },
  };
}

export function PwaPrompts() {
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW();
  const { available, install } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem("jeevansetu.install-dismissed") === "1");
  useEffect(() => {
    listDrafts().catch(() => undefined);
  }, []);

  return (
    <div className="fixed bottom-4 left-4 z-[790] flex max-w-sm flex-col gap-2 lg:left-[264px] print:hidden">
      {needRefresh && (
        <div role="alert" className="flex items-center gap-3 rounded-[12px] border border-line bg-white p-3 shadow-pop">
          <RefreshCw className="size-5 text-ocean-700" />
          <div className="flex-1 text-[13px]"><strong>Update available.</strong> Reload to get the latest JeevanSetu AI.</div>
          <Button size="sm" onClick={() => updateServiceWorker(true)}>Reload</Button>
          <button type="button" onClick={() => setNeedRefresh(false)} aria-label="Dismiss" className="text-muted"><X className="size-4" /></button>
        </div>
      )}
      {available && !dismissed && (
        <div className="flex items-center gap-3 rounded-[12px] border border-line bg-white p-3 shadow-pop">
          <Download className="size-5 text-ocean-700" />
          <div className="flex-1 text-[13px]"><strong>Install JeevanSetu AI</strong> for offline access and quick reporting.</div>
          <Button size="sm" onClick={install}>Install</Button>
          <button type="button" onClick={() => { sessionStorage.setItem("jeevansetu.install-dismissed", "1"); setDismissed(true); }} aria-label="Dismiss" className="text-muted"><X className="size-4" /></button>
        </div>
      )}
    </div>
  );
}
