import { NavLink, useNavigate } from "react-router-dom";
import { ChevronRight, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Tip } from "@/components/ui";
import { useSession } from "@/lib/session";
import { useStore } from "@/data/store";
import { Brand } from "./Brand";
import type { NavItem } from "./nav";

export function Sidebar({ nav, collapsed, onToggle, onNavigate, profilePath }: { nav: NavItem[][]; collapsed: boolean; onToggle?: () => void; onNavigate?: () => void; profilePath: string }) {
  const { t } = useTranslation();
  const { session } = useSession();
  const { data } = useStore();
  const navigate = useNavigate();
  const name = session?.role === "ADMIN" ? data.settings.profile.name : session?.name ?? "Guest";
  const designation = session?.role === "ADMIN" ? data.settings.profile.designation : session?.role === "RESCUE_TEAM" ? "Rescue Team Lead" : "Citizen";
  const initials = name.replace(/^Dr\.\s*/, "").split(/\s+/).map((p) => p[0]).slice(0, 2).join("");

  return (
    <div className="sidebar-gradient flex h-full flex-col text-sidebar-text">
      <div className={cn("flex items-center h-[76px] px-5", collapsed && "justify-center px-0")}>
        <Brand collapsed={collapsed} />
      </div>
      <nav aria-label="Primary" className="flex-1 overflow-y-auto scrollbar-thin px-3 pt-2">
        {nav.map((group, gi) => (
          <div key={gi} className={cn(gi > 0 && "mt-2 pt-2 border-t border-white/10")}>
            {group.map((item) => {
              const link = (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      "group flex items-center gap-3 rounded-[8px] px-3 h-[38px] my-0.5 text-[13.5px] transition-colors",
                      "text-sidebar-text/85 hover:bg-white/[0.07] hover:text-white",
                      isActive && "bg-white/[0.12] text-white border border-white/15 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]",
                      !isActive && "border border-transparent",
                      collapsed && "justify-center px-0",
                    )
                  }
                >
                  <item.icon className="size-[18px] shrink-0 stroke-[1.6]" aria-hidden />
                  {!collapsed && <span className="truncate">{t(`nav.${item.key}`)}</span>}
                  {collapsed && <span className="sr-only">{t(`nav.${item.key}`)}</span>}
                </NavLink>
              );
              return collapsed ? <Tip key={item.to} content={t(`nav.${item.key}`)} side="right">{link}</Tip> : link;
            })}
          </div>
        ))}
      </nav>
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          className={cn("hidden lg:flex mx-3 mb-2 items-center gap-2 rounded-md px-3 py-1.5 text-xs text-sidebar-text/60 hover:text-white hover:bg-white/5", collapsed && "justify-center")}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <><PanelLeftClose className="size-4" /> Collapse</>}
        </button>
      )}
      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => { navigate(profilePath); onNavigate?.(); }}
          className={cn("flex w-full items-center gap-3 rounded-[10px] p-2 text-left hover:bg-white/5", collapsed && "justify-center")}
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent/30 text-[13px] font-semibold text-white ring-1 ring-white/20">{initials}</span>
          {!collapsed && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold text-white">{name}</span>
              <span className="block truncate text-[11.5px] text-sidebar-text/60">{designation}</span>
            </span>
          )}
          {!collapsed && <ChevronRight className="size-4 text-sidebar-text/50" />}
        </button>
        {!collapsed && (
          <div className="mt-2 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-center text-[10px] font-semibold tracking-[0.08em] text-sidebar-text/70">
            {session?.backend ? "DEMO MODE • BACKEND SESSION" : "DEMO MODE • SIMULATED DATA"}
          </div>
        )}
      </div>
    </div>
  );
}
