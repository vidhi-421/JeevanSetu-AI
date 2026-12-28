import { lazy, Suspense, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import * as D from "@radix-ui/react-dialog";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { navFor } from "./nav";
import { useSession } from "@/lib/session";
import { useStore } from "@/data/store";
import { cn } from "@/lib/utils";
import { ChatLauncher } from "@/components/assistant/ChatLauncher";
import { useConversation } from "@/components/assistant/ConversationContext";
import { OfflineBanner, PwaPrompts } from "./SystemBanners";

const ReportReviewDialog = lazy(() => import("@/components/assistant/ReportReviewDialog").then((m) => ({ default: m.ReportReviewDialog })));

export function AppShell() {
  const { session } = useSession();
  const { data } = useStore();
  const { draft } = useConversation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("jeevansetu.sidebar") === "1");
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();
  const role = session?.role ?? "ADMIN";
  const nav = navFor(role);
  const profilePath = role === "ADMIN" ? "/admin/settings" : role === "CITIZEN" ? "/citizen/profile" : "/rescue/profile";

  useEffect(() => setMobileOpen(false), [pathname]);
  useEffect(() => {
    const a = data.settings.accessibility;
    const root = document.documentElement.classList;
    root.toggle("reduce-motion", a.reduceMotion);
    root.toggle("large-text", a.largeText);
    root.toggle("high-contrast", a.highContrast);
  }, [data.settings.accessibility]);

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[2000] focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:shadow-pop">Skip to content</a>
      <aside className={cn("hidden lg:block fixed inset-y-0 left-0 z-[450] transition-[width] duration-200", collapsed ? "w-[76px]" : "w-[248px]")}>
        <Sidebar nav={nav} collapsed={collapsed} profilePath={profilePath} onToggle={() => { localStorage.setItem("jeevansetu.sidebar", collapsed ? "0" : "1"); setCollapsed((c) => !c); }} />
      </aside>
      <D.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-[1000] bg-ocean-900/50 lg:hidden" />
          <D.Content className="fixed inset-y-0 left-0 z-[1001] w-[280px] max-w-[85vw] lg:hidden focus:outline-none">
            <D.Title className="sr-only">Navigation</D.Title>
            <D.Description className="sr-only">Main navigation</D.Description>
            <Sidebar nav={nav} collapsed={false} profilePath={profilePath} onNavigate={() => setMobileOpen(false)} />
          </D.Content>
        </D.Portal>
      </D.Root>
      <div className={cn("flex min-w-0 flex-1 flex-col transition-[padding] duration-200", collapsed ? "lg:pl-[76px]" : "lg:pl-[248px]")}>
        <Header onMenu={() => setMobileOpen(true)} />
        <OfflineBanner />
        <main id="main" className="flex-1 px-3 py-4 md:px-6 md:py-5 pb-24">
          <Outlet />
        </main>
      </div>
      <ChatLauncher />
      {draft && <Suspense fallback={null}><ReportReviewDialog /></Suspense>}
      <PwaPrompts />
    </div>
  );
}
