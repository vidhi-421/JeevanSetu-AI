import { Command } from "cmdk";
import * as D from "@radix-ui/react-dialog";
import { Boxes, FileText, LifeBuoy, MapPin, PhoneCall, Search, Siren, Users, Compass } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useStore } from "@/data/store";
import { useSession } from "@/lib/session";
import { navFor } from "./nav";

export function CommandSearch() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { data, setRegionId } = useStore();
  const { session } = useSession();
  const navigate = useNavigate();
  const role = session?.role ?? "ADMIN";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const areas = useMemo(() => {
    const m = new Map<string, { area: string; regionId: string }>();
    data.incidents.forEach((i) => m.set(`${i.regionId}:${i.area}`, { area: i.area, regionId: i.regionId }));
    return [...m.values()];
  }, [data.incidents]);

  const go = (path: string, region?: string) => {
    if (region) setRegionId(region);
    navigate(path);
    setOpen(false);
  };
  const item = "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] cursor-pointer data-[selected=true]:bg-accent-50";
  const isAdmin = role === "ADMIN";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 w-full min-w-0 items-center gap-2.5 rounded-[10px] border border-line bg-white px-3 text-left text-[13px] text-muted hover:border-[#c3d2d5]"
        aria-label="Open search (Ctrl+K)"
      >
        <Search className="size-4 shrink-0" />
        <span className="truncate flex-1">{t("common.search")}</span>
        <kbd className="hidden xl:inline rounded border border-line bg-canvas px-1.5 text-[10.5px] font-sans">Ctrl + K</kbd>
      </button>
      <D.Root open={open} onOpenChange={setOpen}>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-[1000] bg-ocean-900/40 backdrop-blur-[2px]" />
          <D.Content className="fixed left-1/2 top-[12vh] z-[1001] w-[calc(100vw-24px)] max-w-2xl -translate-x-1/2 overflow-hidden rounded-[14px] border border-line bg-white shadow-pop">
            <D.Title className="sr-only">Search</D.Title>
            <D.Description className="sr-only">Search incidents, locations, teams, resources, shelters and calls</D.Description>
            <Command label="Global search" loop>
              <div className="flex items-center gap-2 border-b border-line px-4">
                <Search className="size-4 text-muted" />
                <Command.Input autoFocus placeholder={t("common.search")} className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-slate-400" />
                <kbd className="rounded border border-line px-1.5 text-[10.5px] text-muted">Esc</kbd>
              </div>
              <Command.List className="max-h-[60vh] overflow-y-auto p-2 scrollbar-thin">
                <Command.Empty className="p-6 text-center text-sm text-muted">{t("common.noResults")}</Command.Empty>
                <Command.Group heading="Navigate" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10.5px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted">
                  {navFor(role).flat().map((n) => (
                    <Command.Item key={n.to} value={`page ${t(`nav.${n.key}`)}`} onSelect={() => go(n.to)} className={item}>
                      <n.icon className="size-4 text-muted" /> {t(`nav.${n.key}`)}
                    </Command.Item>
                  ))}
                  {isAdmin && (
                    <>
                      <Command.Item value="page ai assistant chatbot" onSelect={() => go("/admin/assistant")} className={item}><Compass className="size-4 text-muted" /> {t("nav.assistant")}</Command.Item>
                      <Command.Item value="page voice assistant orb" onSelect={() => go("/admin/voice")} className={item}><Compass className="size-4 text-muted" /> {t("nav.voice")}</Command.Item>
                      <Command.Item value="page image analysis object detection" onSelect={() => go("/admin/image-analysis")} className={item}><Compass className="size-4 text-muted" /> {t("nav.imageAnalysis")}</Command.Item>
                    </>
                  )}
                </Command.Group>
                {isAdmin && (
                  <>
                    <Command.Group heading="Incidents" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10.5px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted">
                      {data.incidents.slice(0, 400).map((i) => (
                        <Command.Item key={i.id} value={`${i.id} ${i.title} ${i.area}`} onSelect={() => go(`/admin/incidents?open=${i.id}`, i.regionId)} className={item}>
                          <Siren className="size-4 text-critical" />
                          <span className="font-medium">{i.id}</span>
                          <span className="truncate text-muted">{i.title} · {i.area}</span>
                        </Command.Item>
                      ))}
                    </Command.Group>
                    <Command.Group heading="Locations" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10.5px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted">
                      {areas.map((a) => (
                        <Command.Item key={`${a.regionId}${a.area}`} value={`location ${a.area}`} onSelect={() => go(`/admin/map?area=${encodeURIComponent(a.area)}`, a.regionId)} className={item}>
                          <MapPin className="size-4 text-muted" /> {a.area}
                        </Command.Item>
                      ))}
                    </Command.Group>
                    <Command.Group heading="Rescue teams" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10.5px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted">
                      {data.teams.map((tm) => (
                        <Command.Item key={tm.id} value={`team ${tm.name} ${tm.agency}`} onSelect={() => go(`/admin/teams?open=${tm.id}`, tm.regionId)} className={item}>
                          <Users className="size-4 text-muted" /> {tm.name} <span className="text-muted">· {tm.area}</span>
                        </Command.Item>
                      ))}
                    </Command.Group>
                    <Command.Group heading="Resources & shelters" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10.5px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted">
                      {data.resources.map((r) => (
                        <Command.Item key={r.id} value={`resource ${r.name} ${r.depot}`} onSelect={() => go(`/admin/resources?open=${r.id}`, r.regionId)} className={item}>
                          <Boxes className="size-4 text-muted" /> {r.name} <span className="text-muted">· {r.depot}</span>
                        </Command.Item>
                      ))}
                      {data.shelters.map((s) => (
                        <Command.Item key={s.id} value={`shelter ${s.name} ${s.area}`} onSelect={() => go(`/admin/resources?tab=shelters`, s.regionId)} className={item}>
                          <LifeBuoy className="size-4 text-muted" /> {s.name}
                        </Command.Item>
                      ))}
                    </Command.Group>
                    <Command.Group heading="Call records" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10.5px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted">
                      {data.calls.map((c) => (
                        <Command.Item key={c.id} value={`call ${c.id} ${c.language} ${c.extracted.location ?? ""}`} onSelect={() => go(`/admin/calling-agent?open=${c.id}`, c.regionId)} className={item}>
                          <PhoneCall className="size-4 text-muted" /> {c.id} <span className="text-muted">· {c.language} · {c.extracted.location}</span>
                        </Command.Item>
                      ))}
                    </Command.Group>
                  </>
                )}
                {role === "CITIZEN" && (
                  <Command.Group heading="Shelters">
                    {data.shelters.map((s) => (
                      <Command.Item key={s.id} value={`shelter ${s.name}`} onSelect={() => go(`/citizen/shelters`, s.regionId)} className={item}>
                        <FileText className="size-4 text-muted" /> {s.name}
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
              </Command.List>
            </Command>
          </D.Content>
        </D.Portal>
      </D.Root>
    </>
  );
}
