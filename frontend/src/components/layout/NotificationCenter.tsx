import * as Popover from "@radix-ui/react-popover";
import { Bell, CheckCheck, PackageOpen, Siren, Truck, Workflow, Info, ClipboardCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useStore } from "@/data/store";
import { useSession } from "@/lib/session";
import { cn, timeAgo } from "@/lib/utils";
import type { AppNotification } from "@/data/types";

const ICON = { incident: Siren, assignment: Truck, mission: ClipboardCheck, resource: PackageOpen, fusion: Workflow, system: Info } as const;
const CATS: (AppNotification["category"] | "all")[] = ["all", "incident", "assignment", "mission", "resource", "fusion"];

export function NotificationCenter() {
  const { t } = useTranslation();
  const { data, actions } = useStore();
  const { session } = useSession();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState<(typeof CATS)[number]>("all");
  const role = session?.role ?? "ADMIN";
  const prefs = data.settings.notifications;

  const mine = useMemo(
    () =>
      data.notifications.filter((n) => {
        if (n.audience !== role && n.audience !== "ALL") return false;
        if (n.category === "incident" && !prefs.incidents) return false;
        if (n.category === "assignment" && !prefs.assignments) return false;
        if (n.category === "resource" && !prefs.resources) return false;
        if (n.category === "fusion" && !prefs.fusion) return false;
        return true;
      }),
    [data.notifications, role, prefs],
  );
  const unread = mine.filter((n) => !n.read).length;
  const shown = mine.filter((n) => cat === "all" || n.category === cat).slice(0, 40);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" aria-label={`${t("common.notifications")} (${unread} unread)`} className="relative grid size-10 place-items-center rounded-[10px] text-ink hover:bg-white">
          <Bell className="size-5 stroke-[1.6]" />
          {unread > 0 && (
            <span className="absolute right-1 top-1 min-w-[18px] rounded-full bg-critical px-1 text-center text-[10px] font-bold leading-[18px] text-white tabular">{unread > 99 ? "99+" : unread}</span>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} className="z-[1100] w-[min(380px,calc(100vw-16px))] rounded-[12px] border border-line bg-white shadow-pop">
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <div>
              <div className="font-heading font-semibold">{t("common.notifications")}</div>
              <div className="text-[11px] text-muted">In-app notifications · no SMS/push delivery configured</div>
            </div>
            <button type="button" onClick={() => actions.markAllRead(role)} className="inline-flex items-center gap-1 text-xs font-medium text-ocean-700 hover:underline">
              <CheckCheck className="size-3.5" /> {t("common.markAllRead")}
            </button>
          </div>
          <div className="flex gap-1 overflow-x-auto px-3 pb-2 scrollbar-thin">
            {CATS.map((c) => (
              <button key={c} type="button" onClick={() => setCat(c)} className={cn("rounded-full border px-2.5 py-0.5 text-[11.5px] capitalize", cat === c ? "border-ocean-800 bg-ocean-800 text-white" : "border-line text-muted hover:bg-canvas")}>
                {c}
              </button>
            ))}
          </div>
          <ul className="max-h-[420px] overflow-y-auto border-t border-line scrollbar-thin">
            {shown.length === 0 && <li className="p-6 text-center text-sm text-muted">You're all caught up.</li>}
            {shown.map((n) => {
              const Icon = ICON[n.category];
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      actions.markRead(n.id);
                      if (n.link) navigate(n.link);
                      setOpen(false);
                    }}
                    className={cn("flex w-full gap-3 border-b border-line/70 px-4 py-3 text-left hover:bg-canvas", !n.read && "bg-accent-50/60")}
                  >
                    <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full", n.category === "incident" ? "bg-red-50 text-critical" : "bg-accent-50 text-ocean-700")}>
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-semibold">{n.title}</span>
                        {!n.read && <span className="size-1.5 shrink-0 rounded-full bg-critical" aria-label="unread" />}
                      </span>
                      <span className="line-clamp-2 text-xs text-muted">{n.body}</span>
                      <span className="text-[11px] text-muted">{timeAgo(n.at)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
