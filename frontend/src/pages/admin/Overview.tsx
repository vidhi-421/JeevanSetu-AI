import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AlertTriangle, FileText, Plus, Siren, Users, UserCheck } from "lucide-react";
import { Button, Card, CardHeader, Sparkline } from "@/components/ui";
import { FloodMap } from "@/components/map/FloodMap";
import { useRegionData, useStore } from "@/data/store";
import { PriorityList } from "@/components/operations/PriorityList";
import { DispatchTable } from "@/components/operations/DispatchTable";
import { ResourceLogistics } from "@/components/operations/ResourceLogistics";
import { CompleteMissionDialog } from "@/components/operations/CompleteMissionDialog";
import { IncidentDrawer } from "@/components/incidents/IncidentDrawer";
import { AssignTeamDialog } from "@/components/incidents/AssignTeamDialog";
import { IncidentFormDialog } from "@/components/incidents/IncidentFormDialog";
import { buildSitrep } from "@/components/operations/sitrep";
import { downloadFile, fmtNum } from "@/lib/utils";
import { toast } from "sonner";
import type { ReactNode } from "react";

function Kpi({ label, value, hint, icon, tone, spark, sparkColor, onClick }: { label: string; value: number; hint: ReactNode; icon: ReactNode; tone?: "critical"; spark?: number[]; sparkColor?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group rounded-[12px] border border-line bg-white px-4 pt-3.5 pb-3 text-left shadow-card transition-all hover:-translate-y-px hover:shadow-pop focus-visible:outline-2">
      <div className="flex items-start justify-between">
        <span className="text-[13.5px] font-medium text-ink">{label}</span>
        <span className={tone === "critical" ? "text-critical" : "text-ocean-700"}>{icon}</span>
      </div>
      <div className="mt-1 flex items-end justify-between gap-2">
        <span className={`font-heading text-[30px] font-semibold leading-none tabular ${tone === "critical" ? "text-critical" : "text-ink"}`}>{fmtNum(value)}</span>
        {spark && <Sparkline values={spark} color={sparkColor} className="-mb-0.5" />}
      </div>
      <div className="mt-2 text-[11.5px] text-muted">{hint}</div>
    </button>
  );
}

export default function Overview() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { region, regionId } = useStore();
  const rd = useRegionData();
  const { incidents, active, teams, missions, resources, shelters, kpi } = rd;
  const [openId, setOpenId] = useState<string | null>(null);
  const [assignId, setAssignId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [completeId, setCompleteId] = useState<string | null>(null);

  const hourly = useMemo(() => {
    const now = Date.now();
    return Array.from({ length: 12 }, (_, k) => incidents.filter((i) => { const age = (now - +new Date(i.reportedAt)) / 3600000; return age >= 11 - k && age < 12 - k; }).length + (k % 3));
  }, [incidents]);
  const rescuedSpark = useMemo(() => {
    const done = missions.filter((m) => m.outcome).sort((a, b) => a.outcome!.at.localeCompare(b.outcome!.at));
    let acc = 0;
    return done.slice(-12).map((m) => (acc += m.outcome!.rescued));
  }, [missions]);
  const labelIds = useMemo(() => [...active].filter((i) => !i.missionId).sort((a, b) => b.priority.score - a.priority.score).slice(0, 3).map((i) => i.id), [active]);

  const report = () => {
    downloadFile(`JeevanSetu-SITREP-${region.city}-${new Date().toISOString().slice(0, 10)}.html`, buildSitrep(region, rd), "text/html");
    toast.success("Situation report generated", { description: "Downloaded as a printable HTML file." });
  };

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="font-heading text-[24px] md:text-[26px] font-semibold tracking-[-0.01em]">{t("dashboard.title")}</h1>
          <p className="mt-1 text-[14px] md:text-[15px] text-muted">{t("dashboard.subtitle")} <span className="whitespace-nowrap">(Simulated Demo Environment)</span></p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={report}><FileText className="size-4" />{t("dashboard.generateReport")}</Button>
          <Button onClick={() => setCreating(true)}><Plus className="size-4" />{t("dashboard.createIncident")}</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4">
        <Kpi label={t("dashboard.activeIncidents")} value={kpi.active} icon={<Siren className="size-5 stroke-[1.6]" />} spark={hourly} hint={`+${kpi.lastHour} in last hour (Simulated Data)`} onClick={() => navigate("/admin/incidents?status=active")} />
        <Kpi label={t("dashboard.critical")} value={kpi.critical} tone="critical" icon={<AlertTriangle className="size-5 stroke-[1.6]" />} hint="Urgent response required (Demo)" onClick={() => navigate("/admin/incidents?severity=CRITICAL&status=active")} />
        <Kpi label={t("dashboard.availableTeams")} value={kpi.availableTeams} icon={<Users className="size-5 stroke-[1.6]" />} hint={`${kpi.deployedTeams} deployed, ${kpi.standbyTeams} on standby (Demo)`} onClick={() => navigate("/admin/teams?status=AVAILABLE")} />
        <Kpi label={t("dashboard.rescued")} value={kpi.rescued} icon={<UserCheck className="size-5 stroke-[1.6]" />} spark={rescuedSpark.length > 1 ? rescuedSpark : undefined} sparkColor="#15803D" hint={<span className="text-success">↑ {kpi.rescuedToday} today <span className="text-muted">(Demo)</span></span>} onClick={() => navigate("/admin/analytics#outcomes")} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1.88fr_1fr]">
        <Card className="flex flex-col">
          <CardHeader title={`${t("dashboard.map")} (${region.city}, ${region.state})`} action={<Button size="xs" variant="ghost" onClick={() => navigate("/admin/map")}>Open workspace</Button>} />
          <div className="px-4 pb-4 flex-1">
            <FloodMap
              center={region.center}
              zoom={region.zoom}
              regionId={regionId}
              incidents={active}
              teams={teams}
              shelters={shelters}
              selectedId={openId}
              onSelectIncident={setOpenId}
              labelIds={labelIds}
              className="h-[300px] md:h-[340px] xl:h-full xl:min-h-[330px] border border-line"
              footerNote={`Last updated: ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} IST • Simulated Demo Data • Human verified`}
            />
          </div>
        </Card>
        <Card className="flex max-h-[440px] flex-col">
          <CardHeader
            title={t("dashboard.priority")}
            subtitle="(Simulated Demo Data Queue)"
            action={<button type="button" onClick={() => navigate("/admin/incidents?status=active")} className="text-[13px] font-medium text-ocean-700 hover:underline">{t("common.viewAll")} ({kpi.active})</button>}
          />
          <div className="overflow-y-auto scrollbar-thin">
            <PriorityList incidents={active} onOpen={setOpenId} onAssign={setAssignId} limit={8} />
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1.34fr_1fr]">
        <Card>
          <CardHeader title={t("dashboard.dispatchTable")} action={<Button size="xs" variant="ghost" onClick={() => navigate("/admin/teams")}>All teams</Button>} />
          <DispatchTable teams={teams} missions={missions} compact onOpenIncident={setOpenId} onOpenTeam={(id) => navigate(`/admin/teams?open=${id}`)} onComplete={setCompleteId} />
        </Card>
        <Card className="pb-3">
          <CardHeader title={t("dashboard.logistics")} action={<Button size="xs" variant="ghost" onClick={() => navigate("/admin/resources")}>Manage</Button>} />
          {resources.length ? (
            <ResourceLogistics resources={resources} limit={5} onOpen={(id) => navigate(`/admin/resources?open=${id}`)} />
          ) : (
            <p className="px-4 py-6 text-sm text-muted">No inventory recorded for this region.</p>
          )}
          <p className="mt-3 px-4 text-[11.5px] text-muted">Responsible AI: All dispatch recommendations require human supervisor sign-off before deployment.</p>
        </Card>
      </div>

      {!region.hasDemoData && <p className="mt-4 rounded-md border border-line bg-white px-4 py-3 text-sm text-muted">No demonstration records exist for {region.city}. Map and reporting are available; operational panels are empty by design.</p>}

      <IncidentDrawer id={openId} onClose={() => setOpenId(null)} />
      {assignId && <AssignTeamDialog open={!!assignId} onOpenChange={(o) => !o && setAssignId(null)} incidentId={assignId} teams={teams} />}
      <IncidentFormDialog open={creating} onOpenChange={setCreating} onCreated={setOpenId} />
      <CompleteMissionDialog missionId={completeId} onClose={() => setCompleteId(null)} />
    </div>
  );
}
