import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ChevronRight, CloudOff, FileText, LifeBuoy, Mic, Navigation, RefreshCw, Siren, Trash2, MessageSquareText, Phone } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardHeader, EmptyState, InventoryBar, MissionBadge, PageHeader, SeverityBadge } from "@/components/ui";
import { FloodMap } from "@/components/map/FloodMap";
import { useRegionData, useStore } from "@/data/store";
import { useSession } from "@/lib/session";
import { backendApi } from "@/lib/api";
import { useOnline } from "@/lib/hooks";
import { deleteDraft, listDrafts, onDraftsChange, readDraft, type DraftRecord } from "@/offline/drafts";
import { syncDrafts } from "@/offline/sync";
import { cn, fmtDistance, fmtTime, haversineM, timeAgo, titleCase } from "@/lib/utils";
import { SAFETY_FALLBACK } from "@/pages/public/safetyContent";

function useMyReports() {
  const { data } = useStore();
  const { session } = useSession();
  return useMemo(() => data.incidents.filter((i) => i.reporterId && i.reporterId === session?.userId), [data.incidents, session?.userId]);
}

export function CitizenDashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { session } = useSession();
  const reports = useMyReports();
  const { shelters } = useRegionData();
  const tiles = [
    { to: "/citizen/report", icon: Siren, label: t("nav.report"), tone: "bg-critical text-white" },
    { to: "/citizen/voice", icon: Mic, label: t("voice.talk"), tone: "sidebar-gradient text-white" },
    { to: "/citizen/assistant", icon: MessageSquareText, label: t("nav.assistant"), tone: "bg-white" },
    { to: "/citizen/shelters", icon: LifeBuoy, label: t("nav.shelters"), tone: "bg-white" },
    { to: "/citizen/reports", icon: FileText, label: t("nav.myReports"), tone: "bg-white" },
    { to: "/citizen/safety", icon: BookOpen, label: t("nav.safety"), tone: "bg-white" },
  ];
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={`Namaste, ${session?.name.split(" ")[0] ?? ""}`} subtitle={t("common.notEmergencyService")} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {tiles.map((x, k) => (
          <button key={x.to} type="button" onClick={() => navigate(x.to)} className={cn("flex min-h-[112px] flex-col justify-between rounded-[14px] border border-line p-4 text-left shadow-card transition-transform hover:-translate-y-px", x.tone, k > 1 && "text-ink")}>
            <x.icon className="size-7" />
            <span className="font-heading text-[15px] font-semibold leading-tight">{x.label}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title={t("nav.myReports")} action={<Link to="/citizen/reports" className="text-sm text-ocean-700">View all</Link>} />
          {reports.length === 0 ? <EmptyState title="No reports yet" description="Reports you submit appear here with their verified status." /> : (
            <ul className="px-4 pb-4 space-y-2">{reports.slice(0, 3).map((r) => <li key={r.id}><Link to={`/citizen/reports/${r.id}`} className="flex items-center justify-between rounded-[10px] border border-line px-3 py-2.5 hover:bg-canvas"><span><strong>{r.id}</strong> <span className="text-sm text-muted">{titleCase(r.status)}</span></span><ChevronRight className="size-4 text-muted" /></Link></li>)}</ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Emergency numbers" />
          <ul className="grid grid-cols-2 gap-2 px-4 pb-4">
            {[["112", "National Emergency"], ["1078", "NDMA Disaster Helpline"], ["108", "Ambulance"], ["101", "Fire"]].map(([n, l]) => (
              <li key={n}><a href={`tel:${n}`} className="flex items-center gap-2 rounded-[10px] border border-line px-3 py-3 hover:bg-canvas"><Phone className="size-4 text-critical" /><span><strong className="font-heading text-lg">{n}</strong><span className="block text-xs text-muted">{l}</span></span></a></li>
            ))}
          </ul>
          <p className="px-4 pb-4 text-xs text-muted">{shelters.filter((s) => s.status === "OPEN").length} relief shelters listed as open in this region.</p>
        </Card>
      </div>
    </div>
  );
}

export function MyReports() {
  const reports = useMyReports();
  const { session } = useSession();
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("nav.myReports")} subtitle={session?.backend ? "Status confirmed by the backend where available." : "Local demo session — reports are not sent to responders."} actions={<Link to="/citizen/report"><Button variant="danger"><Siren className="size-4" />{t("nav.report")}</Button></Link>} />
      {reports.length === 0 ? <Card><EmptyState title="You have not submitted any reports" action={<Link to="/citizen/report"><Button>Report an emergency</Button></Link>} /></Card> : (
        <ul className="space-y-2">
          {reports.map((r) => (
            <li key={r.id}>
              <Link to={`/citizen/reports/${r.id}`} className="block rounded-[12px] border border-line bg-white p-4 shadow-card hover:border-accent">
                <div className="flex items-center justify-between"><strong className="font-heading">{r.id}</strong><SeverityBadge severity={r.severity} /></div>
                <div className="mt-1 text-sm">{r.title}</div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted"><Badge tone={r.backendId ? "success" : "demo"}>{r.backendId ? "Backend confirmed" : "Local demo only"}</Badge>{titleCase(r.status)} · {timeAgo(r.reportedAt)}</div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const STEPS = ["REPORTED", "VERIFIED", "ASSIGNED", "EN_ROUTE", "ON_SCENE", "RESOLVED"] as const;
export function ReportDetail() {
  const { id } = useParams();
  const { data } = useStore();
  const inc = data.incidents.find((i) => i.id === id);
  const history = useQuery({ queryKey: ["history", inc?.backendId], queryFn: () => backendApi.incidentHistory(inc!.backendId!), enabled: !!inc?.backendId, retry: false });
  if (!inc) return <Card><EmptyState title="Report not found" action={<Link to="/citizen/reports"><Button>Back to my reports</Button></Link>} /></Card>;
  const mission = data.missions.find((m) => m.id === inc.missionId);
  const idx = Math.max(0, STEPS.indexOf(inc.status as (typeof STEPS)[number]));
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={`Report ${inc.id}`} subtitle={inc.title} eyebrow={<Badge tone={inc.backendId ? "success" : "demo"}>{inc.backendId ? `Backend reference ${inc.backendId.slice(0, 8)}` : "Local demo only — not delivered"}</Badge>} />
      <Card className="p-4">
        <h2 className="mb-4 font-heading font-semibold">Emergency status</h2>
        {inc.status === "REJECTED" ? <p className="text-critical">This report was closed after review. If you are still in danger call 112.</p> : (
          <ol className="grid grid-cols-6 gap-1">
            {STEPS.map((s, k) => (
              <li key={s} className="text-center">
                <div className={cn("mx-auto h-1.5 rounded-full", k <= idx ? "bg-ocean-700" : "bg-line")} />
                <div className={cn("mt-1.5 text-[11px]", k === idx ? "font-semibold text-ink" : "text-muted")}>{titleCase(s)}</div>
              </li>
            ))}
          </ol>
        )}
        {mission && <div className="mt-4 flex items-center gap-2 text-sm">Response team: <MissionBadge status={mission.status} /></div>}
        <p className="mt-3 text-xs text-muted">Status changes only after human review by the command center. Dispatch is never automatic.</p>
      </Card>
      <Card className="overflow-hidden"><FloodMap center={[inc.lat, inc.lng]} zoom={15} regionId={inc.regionId} incidents={[inc]} cluster={false} showLayerPanel={false} showLegend={false} className="h-56" /></Card>
      <Card className="p-4">
        <h2 className="mb-3 font-heading font-semibold">Timeline</h2>
        <ol className="space-y-2 text-sm">
          {(history.data ? history.data.map((h) => ({ at: h.created_at, label: `${titleCase(h.new_status)}${h.remarks ? ` — ${h.remarks}` : ""}`, by: "Backend" })) : inc.timeline).map((tl, k) => (
            <li key={k} className="flex gap-3"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-ocean-700" /><span><span className="block">{tl.label}</span><span className="text-xs text-muted">{fmtTime(tl.at)}</span></span></li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

export function Shelters() {
  const { t } = useTranslation();
  const { region, regionId } = useStore();
  const { shelters } = useRegionData();
  const [me, setMe] = useState<[number, number] | null>(null);
  const sorted = useMemo(() => [...shelters].map((s) => ({ s, d: me ? haversineM(me, [s.lat, s.lng]) : null })).sort((a, b) => (a.d ?? 0) - (b.d ?? 0)), [shelters, me]);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t("nav.shelters")} subtitle="Capacity and status are as recorded by administrators — confirm with local authorities before travelling." actions={<Button onClick={() => navigator.geolocation?.getCurrentPosition((p) => setMe([p.coords.latitude, p.coords.longitude]), () => toast.error("Location unavailable"))}><Navigation className="size-4" />Sort by my distance</Button>} />
      <div className="grid gap-4 md:grid-cols-[1fr_1.1fr]">
        <ul className="space-y-2">
          {sorted.length === 0 && <Card><EmptyState title={`No shelters listed for ${region.city}`} /></Card>}
          {sorted.map(({ s, d }) => (
            <li key={s.id} className="rounded-[12px] border border-line bg-white p-4 shadow-card">
              <div className="flex items-start justify-between gap-2"><div><div className="font-heading font-semibold">{s.name}</div><div className="text-xs text-muted">{s.area}{d !== null ? ` · ${fmtDistance(d)} straight-line` : ""}</div></div><Badge tone={s.status === "OPEN" ? "success" : "critical"}>{s.status}</Badge></div>
              <div className="mt-3 flex items-center gap-3 text-sm"><InventoryBar used={s.occupancy} total={s.capacity} /><span className="tabular whitespace-nowrap">{s.occupancy}/{s.capacity}</span></div>
              <div className="mt-2 text-xs text-muted">{s.facilities.join(" · ")} · {s.verified ? "Verified by administrator" : "Unverified listing"}</div>
              <a className="mt-2 inline-block text-sm text-ocean-700 hover:underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/directions?route=${me ? `${me[0]},${me[1]}` : ""};${s.lat},${s.lng}`}>Open directions in OpenStreetMap ↗</a>
            </li>
          ))}
        </ul>
        <Card className="overflow-hidden"><FloodMap center={region.center} zoom={region.zoom} regionId={regionId} shelters={shelters} picked={me} showLegend={false} className="h-[520px]" /></Card>
      </div>
    </div>
  );
}

export function SafetyGuidelines() {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ["safety"], queryFn: backendApi.safety, retry: false });
  const items = q.data ?? SAFETY_FALLBACK;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("nav.safety")} subtitle="Verified guidance from the JeevanSetu safety knowledge base. Available offline once loaded." />
      <div className="space-y-3">
        {items.map((s) => <Card key={s.id} className="p-4"><h2 className="font-heading font-semibold">{s.title}</h2><p className="mt-1 text-[15px] leading-relaxed">{s.content}</p></Card>)}
      </div>
      <p className="mt-4 text-sm text-muted">{t("common.notEmergencyService")}</p>
    </div>
  );
}

const STATUS_LABEL: Record<DraftRecord["status"], { key: string; tone: "high" | "info" | "success" | "critical" | "neutral" }> = {
  SAVED_OFFLINE: { key: "report.savedOffline", tone: "neutral" },
  WAITING: { key: "report.waiting", tone: "high" },
  SYNCING: { key: "report.syncing", tone: "info" },
  SUBMITTED: { key: "report.submitted", tone: "success" },
  FAILED: { key: "report.failed", tone: "critical" },
};

export function Drafts() {
  const { t } = useTranslation();
  const online = useOnline();
  const { session } = useSession();
  const { actions, regionId } = useStore();
  const [drafts, setDrafts] = useState<DraftRecord[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const load = () => listDrafts().then(setDrafts).catch(() => setDrafts([]));
    load();
    return onDraftsChange(load);
  }, []);
  const retry = async () => {
    setBusy(true);
    await syncDrafts(async (d, backendId) => {
      const p = await readDraft(d);
      actions.createIncident({ ...p, regionId, category: p.category as never, source: "offline-sync", backendId, simulated: false, reporterId: session?.userId });
    });
    setBusy(false);
  };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("nav.drafts")} subtitle="Encrypted on this device (AES-GCM, non-extractable key). Drafts expire after 72 hours. Saved drafts have NOT reached responders until marked submitted."
        actions={<Button onClick={retry} loading={busy} disabled={!online || !session?.backend}><RefreshCw className="size-4" />Sync now</Button>} />
      {!session?.backend && <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">Sign in with a backend session to synchronise drafts.</p>}
      {drafts.length === 0 ? <Card><EmptyState icon={<CloudOff className="size-5" />} title="No offline drafts" description="When you report while offline, your report is stored here until it can be sent." /></Card> : (
        <ul className="space-y-2">
          {drafts.map((d) => (
            <li key={d.id} className="flex items-center gap-3 rounded-[12px] border border-line bg-white p-4">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{d.summary}</div>
                <div className="text-xs text-muted">{fmtTime(new Date(d.createdAt).toISOString())} · attempts {d.attempts}{d.lastError ? ` · ${d.lastError}` : ""}{d.backendId ? ` · ref ${d.backendId.slice(0, 8)}` : ""}</div>
              </div>
              <Badge tone={STATUS_LABEL[d.status].tone}>{t(STATUS_LABEL[d.status].key)}</Badge>
              <Button size="icon" variant="ghost" aria-label="Delete draft" onClick={() => deleteDraft(d.id)}><Trash2 className="size-4" /></Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
