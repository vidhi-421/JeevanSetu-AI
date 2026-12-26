import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download } from "lucide-react";
import { Button, Card, CardHeader, DemoBadge, PageHeader, Segmented, Stat } from "@/components/ui";
import { useRegionData, useStore } from "@/data/store";
import { downloadFile, titleCase, toCsv } from "@/lib/utils";

const C = ["#142D38", "#285C63", "#6FA8AD", "#A9CBCE", "#D97706", "#DC2626"];
const SEV_C = { CRITICAL: "#DC2626", HIGH: "#D97706", MEDIUM: "#CA8A04", LOW: "#285C63" };
const RANGES = { "24h": 1, "7d": 7, "30d": 30, "90d": 90 } as const;
const tip = { contentStyle: { borderRadius: 10, border: "1px solid #DCE5E7", fontSize: 12 } };

export default function Analytics() {
  const { data } = useStore();
  const { incidents, missions, resources, teams, calls } = useRegionData();
  const [range, setRange] = useState<keyof typeof RANGES>("7d");
  const since = Date.now() - RANGES[range] * 86400000;
  const inRange = useMemo(() => incidents.filter((i) => +new Date(i.reportedAt) >= since), [incidents, since]);

  const trend = useMemo(() => {
    const buckets = range === "24h" ? 24 : RANGES[range];
    const size = range === "24h" ? 3600000 : 86400000;
    return Array.from({ length: buckets }, (_, k) => {
      const start = Date.now() - (buckets - k) * size;
      const list = incidents.filter((i) => { const t = +new Date(i.reportedAt); return t >= start && t < start + size; });
      return { label: range === "24h" ? new Date(start).getHours() + ":00" : new Date(start).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }), Reported: list.length, Critical: list.filter((i) => i.severity === "CRITICAL").length };
    });
  }, [incidents, range]);
  const severity = (["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((s) => ({ name: s, value: inRange.filter((i) => i.severity === s).length }));
  const response = useMemo(() => missions.filter((m) => m.outcome).map((m) => {
    const inc = data.incidents.find((i) => i.id === m.incidentId);
    return inc ? Math.max(5, Math.round((+new Date(m.assignedAt) - +new Date(inc.reportedAt)) / 60000) + 20) : 0;
  }), [missions, data.incidents]);
  const respBuckets = ["<30", "30–60", "60–120", ">120"].map((b, k) => ({ name: `${b} min`, Missions: response.filter((r) => [r < 30, r >= 30 && r < 60, r >= 60 && r < 120, r >= 120][k]).length }));
  const util = resources.map((r) => ({ name: r.name.replace(/ & .*/, ""), Allocated: Math.round((r.allocated / r.total) * 100), Available: 100 - Math.round((r.allocated / r.total) * 100) }));
  const workload = teams.map((t) => ({ name: t.name.replace(/\s*\(.*\)/, ""), Missions: missions.filter((m) => m.teamId === t.id).length })).sort((a, b) => b.Missions - a.Missions).slice(0, 10);
  const geo = useMemo(() => {
    const m = new Map<string, number>();
    inRange.forEach((i) => m.set(i.area, (m.get(i.area) ?? 0) + 1));
    return [...m.entries()].map(([name, Incidents]) => ({ name, Incidents })).sort((a, b) => b.Incidents - a.Incidents).slice(0, 10);
  }, [inRange]);
  const outcomes = [
    { name: "Resolved", value: inRange.filter((i) => i.status === "RESOLVED").length },
    { name: "In progress", value: inRange.filter((i) => ["ASSIGNED", "EN_ROUTE", "ON_SCENE"].includes(i.status)).length },
    { name: "Awaiting", value: inRange.filter((i) => ["REPORTED", "VERIFIED"].includes(i.status)).length },
    { name: "Rejected/merged", value: inRange.filter((i) => ["REJECTED", "MERGED"].includes(i.status)).length },
  ];
  const langs = useMemo(() => {
    const m = new Map<string, number>();
    calls.forEach((c) => m.set(c.language, (m.get(c.language) ?? 0) + 1));
    inRange.forEach((i) => { const l = { hi: "Hindi", en: "English", gu: "Gujarati" }[i.language] ?? i.language; m.set(l, (m.get(l) ?? 0) + 1); });
    return [...m.entries()].map(([name, value]) => ({ name, value }));
  }, [calls, inRange]);
  const rescued = missions.reduce((s, m) => s + (m.outcome?.rescued ?? 0), 0);
  const avgResp = response.length ? Math.round(response.reduce((a, b) => a + b, 0) / response.length) : 0;

  const exportReport = () =>
    downloadFile(`analytics-${range}.csv`, toCsv([
      ...trend.map((t) => ({ section: "trend", key: t.label, value: t.Reported, extra: t.Critical })),
      ...severity.map((s) => ({ section: "severity", key: s.name, value: s.value, extra: "" })),
      ...util.map((u) => ({ section: "utilization_pct", key: u.name, value: u.Allocated, extra: "" })),
      ...geo.map((g) => ({ section: "geography", key: g.name, value: g.Incidents, extra: "" })),
      ...outcomes.map((o) => ({ section: "outcomes", key: o.name, value: o.value, extra: "" })),
    ]));

  return (
    <div className="mx-auto max-w-[1440px]">
      <PageHeader title="Analytics" subtitle="Computed live from the shared operational records." eyebrow={<DemoBadge>Simulated data</DemoBadge>}
        actions={<><Segmented value={range} onChange={setRange} options={Object.keys(RANGES).map((r) => ({ value: r as keyof typeof RANGES, label: r }))} /><Button variant="secondary" onClick={exportReport}><Download className="size-4" />Download report</Button></>} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Incidents in range" value={inRange.length} />
        <Stat label="Critical" value={severity[0].value} tone="critical" />
        <Stat label="People rescued (all time)" value={rescued} tone="success" />
        <Stat label="Avg. response (est.)" value={`${avgResp} min`} hint="Report → dispatch + transit" />
        <Stat label="Teams" value={teams.length} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="lg:col-span-2"><CardHeader title="Incident trends" subtitle={`Reported vs critical · ${range}`} />
          <div className="h-64 px-2 pb-3"><ResponsiveContainer><AreaChart data={trend}><defs><linearGradient id="gR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#285C63" stopOpacity={0.35} /><stop offset="1" stopColor="#285C63" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#EEF2F3" vertical={false} /><XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94A3B8" /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94A3B8" width={30} /><Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} /><Area type="monotone" dataKey="Reported" stroke="#285C63" fill="url(#gR)" strokeWidth={2} /><Area type="monotone" dataKey="Critical" stroke="#DC2626" fill="transparent" strokeWidth={2} /></AreaChart></ResponsiveContainer></div>
        </Card>
        <Card><CardHeader title="Severity distribution" />
          <div className="h-60"><ResponsiveContainer><PieChart><Pie data={severity} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>{severity.map((s) => <Cell key={s.name} fill={SEV_C[s.name]} />)}</Pie><Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => titleCase(String(v))} /></PieChart></ResponsiveContainer></div>
        </Card>
        <Card><CardHeader title="Rescue response times" subtitle="Completed missions, estimated" />
          <div className="h-60 px-2"><ResponsiveContainer><BarChart data={respBuckets}><CartesianGrid stroke="#EEF2F3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={30} /><Tooltip {...tip} /><Bar dataKey="Missions" fill="#285C63" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </Card>
        <Card><CardHeader title="Resource utilization" subtitle="% of stock allocated" />
          <div className="h-64 px-2"><ResponsiveContainer><BarChart data={util} layout="vertical" margin={{ left: 30 }}><CartesianGrid stroke="#EEF2F3" horizontal={false} /><XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" /><YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={110} /><Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} /><Bar dataKey="Allocated" stackId="a" fill="#1D444E" /><Bar dataKey="Available" stackId="a" fill="#DCE5E7" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div>
        </Card>
        <Card><CardHeader title="Team workload" subtitle="Missions per team (top 10)" />
          <div className="h-64 px-2"><ResponsiveContainer><BarChart data={workload}><CartesianGrid stroke="#EEF2F3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-25} textAnchor="end" height={60} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={30} /><Tooltip {...tip} /><Bar dataKey="Missions" fill="#6FA8AD" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </Card>
        <Card><CardHeader title="Geographical distribution" subtitle="Incidents by locality" />
          <div className="h-64 px-2"><ResponsiveContainer><BarChart data={geo} layout="vertical" margin={{ left: 20 }}><CartesianGrid stroke="#EEF2F3" horizontal={false} /><XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} /><YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={110} /><Tooltip {...tip} /><Bar dataKey="Incidents" fill="#285C63" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div>
        </Card>
        <Card id="outcomes"><CardHeader title="Rescue outcomes" />
          <div className="h-60"><ResponsiveContainer><PieChart><Pie data={outcomes} dataKey="value" nameKey="name" outerRadius={85}>{outcomes.map((_, k) => <Cell key={k} fill={C[k]} />)}</Pie><Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} /></PieChart></ResponsiveContainer></div>
        </Card>
        <Card><CardHeader title="Communication languages" subtitle="Reports and calls" />
          <div className="h-60 px-2"><ResponsiveContainer><BarChart data={langs}><CartesianGrid stroke="#EEF2F3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={30} /><Tooltip {...tip} /><Bar dataKey="value" name="Count" radius={[6, 6, 0, 0]}>{langs.map((_, k) => <Cell key={k} fill={C[k % 4]} />)}</Bar></BarChart></ResponsiveContainer></div>
        </Card>
      </div>
    </div>
  );
}
