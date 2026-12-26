import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Menu, X } from "lucide-react";
import { Brand } from "@/components/layout/Brand";
import { LanguageSelector } from "@/components/layout/LanguageSelector";
import { Button } from "@/components/ui";
import { useSession } from "@/lib/session";
import { homeFor } from "@/components/layout/nav";
import { cn } from "@/lib/utils";

const LINKS = [["/", "Home"], ["/about", "About"], ["/how-it-works", "How It Works"], ["/features", "Features"], ["/safety", "Safety Guidelines"], ["/contact", "Contact"]] as const;

export function PublicLayout() {
  const { t } = useTranslation();
  const { session } = useSession();
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-dvh bg-canvas">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2">Skip to content</a>
      <header className="sticky top-0 z-40 sidebar-gradient text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:px-6">
          <Link to="/" aria-label="JeevanSetu AI home"><Brand subtitle="FLOOD INTEL" /></Link>
          <nav aria-label="Public" className="ml-6 hidden flex-1 items-center gap-1 lg:flex">
            {LINKS.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => cn("rounded-md px-3 py-2 text-[13.5px] text-sidebar-text/80 hover:text-white hover:bg-white/5", isActive && "text-white bg-white/10")}>{label}</NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden sm:inline-flex"><LanguageSelector variant="dark" /></span>
            {session ? (
              <Link to={homeFor(session.role)}><Button variant="subtle" size="sm">Open console</Button></Link>
            ) : (
              <Link to="/sign-in" className="hidden sm:block"><Button variant="ghost" size="sm" className="text-white hover:bg-white/10">{t("public.signIn")}</Button></Link>
            )}
            <Link to="/report"><Button variant="danger" size="sm">{t("nav.report")}</Button></Link>
            <button type="button" className="grid size-9 place-items-center rounded-md hover:bg-white/10 lg:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? <X className="size-5" /> : <Menu className="size-5" />}</button>
          </div>
        </div>
        {open && (
          <nav aria-label="Mobile" className="border-t border-white/10 px-4 pb-4 lg:hidden">
            {LINKS.map(([to, label]) => <NavLink key={to} to={to} onClick={() => setOpen(false)} className="block rounded-md px-3 py-2.5 text-sidebar-text/90 hover:bg-white/5">{label}</NavLink>)}
            <NavLink to="/sign-in" onClick={() => setOpen(false)} className="block rounded-md px-3 py-2.5 text-sidebar-text/90 hover:bg-white/5">{t("public.signIn")}</NavLink>
            <div className="mt-2 px-3"><LanguageSelector variant="dark" /></div>
          </nav>
        )}
      </header>
      <main id="main"><Outlet /></main>
      <footer className="mt-16 border-t border-line bg-white">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-10 md:grid-cols-4 md:px-6">
          <div className="md:col-span-2">
            <Brand light={false} />
            <p className="mt-3 max-w-md text-sm text-muted">{t("common.notEmergencyService")} JeevanSetu AI is an independent project and is not affiliated with any government agency.</p>
          </div>
          <div className="text-sm"><div className="mb-2 font-semibold">Platform</div>{LINKS.slice(1).map(([to, l]) => <Link key={to} to={to} className="block py-1 text-muted hover:text-ink">{l}</Link>)}</div>
          <div className="text-sm"><div className="mb-2 font-semibold">Emergency</div>{[["112", "National Emergency"], ["1078", "NDMA Helpline"], ["108", "Ambulance"]].map(([n, l]) => <a key={n} href={`tel:${n}`} className="block py-1 text-muted hover:text-ink"><strong className="text-ink">{n}</strong> {l}</a>)}</div>
        </div>
        <div className="border-t border-line py-4 text-center text-xs text-muted">Map data © OpenStreetMap contributors. Demonstration data is simulated.</div>
      </footer>
    </div>
  );
}
