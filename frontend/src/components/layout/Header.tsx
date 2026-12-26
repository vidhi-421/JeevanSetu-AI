import { CircleHelp, LogOut, Menu as MenuIcon, RefreshCcw, UserCog, Wifi, WifiOff, Server } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useSession } from "@/lib/session";
import { useOnline } from "@/lib/hooks";
import { useStore } from "@/data/store";
import { Badge, Dialog, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, Tip } from "@/components/ui";
import { cn } from "@/lib/utils";
import { CommandSearch } from "./CommandSearch";
import { LocationSelector } from "./LocationSelector";
import { LanguageSelector } from "./LanguageSelector";
import { NotificationCenter } from "./NotificationCenter";
import { homeFor } from "./nav";
import type { Role } from "@/data/types";

export function Header({ onMenu }: { onMenu: () => void }) {
  const { t } = useTranslation();
  const { session, backendStatus, demoSignIn, signOut } = useSession();
  const { data, actions } = useStore();
  const online = useOnline();
  const navigate = useNavigate();
  const [help, setHelp] = useState(false);
  const role = session?.role ?? "ADMIN";
  const name = role === "ADMIN" ? data.settings.profile.name : session?.name ?? "";

  const switchRole = async (r: Role) => {
    await demoSignIn(r);
    navigate(homeFor(r));
  };

  return (
    <header className="sticky top-0 z-[400] border-b border-line bg-canvas/90 backdrop-blur-md">
      <div className="flex h-[64px] md:h-[76px] items-center gap-2 md:gap-3 px-3 md:px-6">
        <button type="button" onClick={onMenu} className="lg:hidden grid size-10 place-items-center rounded-[10px] border border-line bg-white" aria-label="Open navigation">
          <MenuIcon className="size-5" />
        </button>
        <div className="min-w-0 flex-1 md:max-w-[300px] xl:max-w-[330px]">
          <CommandSearch />
        </div>
        <LocationSelector className="hidden md:inline-flex max-w-[230px] xl:max-w-[260px]" />
        <div className="flex-1 hidden md:block" />
        <Tip content={backendStatus === "connected" ? "Backend API connected · operational dashboards use simulated demo data" : "Backend API unavailable · showing local simulated data"}>
          <span className="hidden 2xl:inline-flex">
            <Badge tone="demo" className="h-7 rounded-full px-3 text-[11px] font-medium">{t("common.demoMode")}</Badge>
          </span>
        </Tip>
        <Tip content={`${online ? "Online" : "Offline"} · API ${backendStatus}`}>
          <span className={cn("hidden sm:grid size-8 place-items-center rounded-full", online ? "text-success" : "text-critical")} aria-label={online ? "Online" : "Offline"}>
            {online ? (backendStatus === "connected" ? <Wifi className="size-4" /> : <Server className="size-4 text-warning" />) : <WifiOff className="size-4" />}
          </span>
        </Tip>
        <span className="hidden sm:inline-flex"><LanguageSelector /></span>
        <NotificationCenter />
        <button type="button" onClick={() => setHelp(true)} className="hidden sm:grid size-10 place-items-center rounded-[10px] hover:bg-white" aria-label={t("common.help")}>
          <CircleHelp className="size-5 stroke-[1.6]" />
        </button>
        <Menu>
          <MenuTrigger asChild>
            <button type="button" className="flex items-center gap-2.5 rounded-[10px] py-1 pl-1 pr-2 hover:bg-white" aria-label="Profile menu">
              <span className="grid size-9 place-items-center rounded-full bg-ocean-800 text-[13px] font-semibold text-white">
                {role === "ADMIN" ? "ND" : name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
              </span>
              <span className="hidden xl:block text-left leading-tight">
                <span className="block text-[13px] font-semibold">{role === "ADMIN" ? "NDRF" : name}</span>
                <span className="block text-[11.5px] text-muted">{role === "ADMIN" ? "Command / Admin" : role === "CITIZEN" ? "Citizen" : "Rescue Team"}</span>
              </span>
            </button>
          </MenuTrigger>
          <MenuContent className="w-64">
            <MenuLabel>{session?.backend ? "Backend session" : "Local demo session"}</MenuLabel>
            <div className="px-2.5 pb-2 text-xs text-muted">{session?.email}</div>
            <MenuSeparator />
            <MenuItem onSelect={() => navigate(role === "ADMIN" ? "/admin/settings" : role === "CITIZEN" ? "/citizen/profile" : "/rescue/profile")}><UserCog className="size-4" /> Profile & settings</MenuItem>
            <MenuSeparator />
            <MenuLabel>Demonstration role switcher</MenuLabel>
            {(["ADMIN", "CITIZEN", "RESCUE_TEAM"] as Role[]).map((r) => (
              <MenuItem key={r} onSelect={() => switchRole(r)}>
                <span className={cn("size-2 rounded-full", r === role ? "bg-success" : "bg-slate-300")} />
                {r === "ADMIN" ? "Administrator" : r === "CITIZEN" ? "Citizen" : "Rescue Team"}
              </MenuItem>
            ))}
            <MenuSeparator />
            <MenuItem onSelect={() => actions.resetDemo()}><RefreshCcw className="size-4" /> Reset demo data</MenuItem>
            <MenuItem danger onSelect={async () => { await signOut(); navigate("/"); }}><LogOut className="size-4" /> {t("common.signOut")}</MenuItem>
          </MenuContent>
        </Menu>
      </div>
      <Dialog open={help} onOpenChange={setHelp} title="Help & keyboard shortcuts" description="JeevanSetu AI command center">
        <ul className="space-y-2 text-sm">
          <li><kbd className="rounded border border-line px-1.5 text-xs">Ctrl + K</kbd> Global search across incidents, locations, teams, resources, shelters and calls.</li>
          <li><kbd className="rounded border border-line px-1.5 text-xs">Esc</kbd> Close dialogs, drawers and fullscreen map.</li>
          <li>Dispatch requires human verification. AI outputs are decision support only.</li>
          <li>Operational records on this console are <strong>simulated demonstration data</strong>. Citizen reports and chatbot messages are sent to the backend when it is connected.</li>
          <li className="text-muted">{t("common.notEmergencyService")}</li>
        </ul>
      </Dialog>
    </header>
  );
}
