import { scorePriority } from "@/lib/priority";
import type {
  Allocation, AppData, AuditEvent, CallRecord, FusionGroup, Incident, IncidentCategory, IncidentStatus,
  Mission, AppNotification, Resource, Shelter, Team,
} from "./types";

/** Deterministic PRNG so the demonstration dataset is stable across reloads. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Area = [name: string, lat: number, lng: number];
const AREAS: Record<string, Area[]> = {
  delhi: [
    ["Yamuna Bazaar", 28.6625, 77.2355], ["Majnu ka Tilla", 28.7, 77.228], ["Old Usmanpur", 28.68, 77.256],
    ["Mayur Vihar Ph-1", 28.606, 77.29], ["Geeta Colony", 28.653, 77.274], ["Shastri Park", 28.673, 77.251],
    ["Kashmere Gate", 28.667, 77.228], ["Okhla", 28.562, 77.292], ["Batla House", 28.563, 77.282],
    ["Sonia Vihar", 28.723, 77.255], ["Burari", 28.75, 77.2], ["Wazirabad", 28.721, 77.231],
    ["Nigambodh Ghat", 28.661, 77.237], ["Laxmi Nagar", 28.631, 77.277], ["ITO", 28.628, 77.241],
    ["Jaitpur", 28.516, 77.307], ["Akshardham", 28.6127, 77.2773],
  ],
  vadodara: [
    ["Akota", 22.298, 73.17], ["Sayajigunj", 22.311, 73.18], ["Manjalpur", 22.27, 73.193],
    ["Karelibaug", 22.322, 73.2], ["Fatehgunj", 22.324, 73.185], ["Kalaghoda", 22.31, 73.187],
    ["Vadsar", 22.254, 73.182], ["Harni", 22.34, 73.213], ["Sama", 22.342, 73.19],
    ["Nizampura", 22.333, 73.174], ["Gotri", 22.313, 73.139], ["Alkapuri", 22.308, 73.165],
  ],
};

const TEMPLATES: { cat: IncidentCategory; title: string; desc: string; trapped?: [number, number]; vulnerable?: string[]; injuries?: boolean }[] = [
  { cat: "PEOPLE_TRAPPED", title: "people trapped on rooftop", desc: "Family stranded on the terrace as water reaches the first floor.", trapped: [3, 9], vulnerable: ["elderly"] },
  { cat: "MEDICAL_EMERGENCY", title: "Medical emergency in flooded lane", desc: "Resident needs urgent medical attention; road access is submerged.", injuries: true, vulnerable: ["pregnant woman"] },
  { cat: "SUPPLY_SHORTAGE", title: "Food & clean water shortage", desc: "Residents cut off for two days are running out of drinking water." },
  { cat: "RESIDENTIAL_FLOODING", title: "Water level rising, isolated apartment", desc: "Ground floor flooded, residents moving to upper floors." },
  { cat: "EVACUATION_NEEDED", title: "Evacuation requested for colony", desc: "Low-lying houses need evacuation before nightfall.", vulnerable: ["children"] },
  { cat: "INFRASTRUCTURE_DAMAGE", title: "Electric pole fallen in water", desc: "Live wire suspected near a waterlogged junction." },
  { cat: "WATERLOGGING", title: "Severe waterlogging on main road", desc: "Knee-deep water blocking access for emergency vehicles." },
  { cat: "PEOPLE_TRAPPED", title: "Vehicle stranded in underpass", desc: "Car with passengers stuck in an underpass with rising water.", trapped: [2, 4] },
];

const iso = (minsAgo: number, now: number) => new Date(now - minsAgo * 60000).toISOString();

export function createSeed(now = Date.now()): AppData {
  const rand = mulberry32(20240917);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  let seq = 1036;
  const incidents: Incident[] = [];
  const teams: Team[] = [];
  const missions: Mission[] = [];
  const resources: Resource[] = [];
  const allocations: Allocation[] = [];
  const shelters: Shelter[] = [];
  const calls: CallRecord[] = [];
  const fusion: FusionGroup[] = [];
  const audit: AuditEvent[] = [];

  const mkIncident = (
    regionId: string, area: Area, tpl: (typeof TEMPLATES)[number], minsAgo: number,
    overrides: Partial<Incident> = {},
  ): Incident => {
    const trapped = tpl.trapped ? int(tpl.trapped[0], tpl.trapped[1]) : tpl.cat === "PEOPLE_TRAPPED" ? 2 : rand() > 0.6 ? null : 0;
    const affected = int(3, 40);
    const vulnerable = tpl.vulnerable ?? (rand() > 0.75 ? ["elderly"] : []);
    const injuries = tpl.injuries ?? (rand() > 0.8 ? true : rand() > 0.5 ? false : null);
    const p = scorePriority({ category: tpl.cat, peopleAffected: affected, peopleTrapped: trapped, injuries, vulnerable });
    const id = `JS-${seq++}`;
    const reportedAt = iso(minsAgo, now);
    const sources = ["citizen-app", "call", "chatbot", "voice"] as const;
    const source = pick([...sources]);
    return {
      id, regionId, area: area[0],
      lat: area[1] + (rand() - 0.5) * 0.012, lng: area[2] + (rand() - 0.5) * 0.012,
      title: tpl.cat === "PEOPLE_TRAPPED" && trapped ? `${trapped} ${tpl.title}` : tpl.title,
      description: tpl.desc, language: pick(["hi", "en", "hi", "gu", "en"]),
      severity: p.severity, category: tpl.cat, peopleAffected: affected, peopleTrapped: trapped,
      injuries, vulnerable, reportedAt, verification: "PENDING", status: "REPORTED", source,
      evidence: [
        { id: `${id}-e1`, type: "text", label: "Original report text", detail: tpl.desc, verified: false },
        ...(source === "call" || source === "voice" ? [{ id: `${id}-e2`, type: "voice" as const, label: "Emergency call audio (simulated)", verified: rand() > 0.5 }] : []),
        ...(rand() > 0.6 ? [{ id: `${id}-e3`, type: "image" as const, label: "Citizen photo (sample)", verified: false }] : []),
      ],
      priority: { score: p.score, factors: p.factors, uncertainty: p.uncertainty, recommendation: `Recommended ${p.severity.toLowerCase()} priority` },
      aiReview: "PENDING",
      timeline: [{ at: reportedAt, label: `Report received via ${source.replace("-", " ")}`, by: "System" }],
      simulated: true,
      ...overrides,
    };
  };

  const agencies: Record<string, [string, string, string[]][]> = {
    delhi: [
      ["NDRF Team 16-A", "NDRF", ["2 boats", "life jackets"]], ["Delhi Fire Unit 12", "Fire & Rescue", ["1 boat", "pump"]],
      ["Civil Defence East 05", "Civil Defence", ["2 trucks"]], ["DDMA QRT 02", "DDMA", ["1 inflatable"]],
      ["SDRF Delhi Boat 04", "SDRF", ["2 boats"]], ["NDRF Team 16-B", "NDRF", ["3 boats", "medical kit"]],
      ["Delhi Fire Unit 07", "Fire & Rescue", ["ladder truck"]], ["Civil Defence North 03", "Civil Defence", ["1 truck"]],
      ["Medical QRT Shahdara", "Health Dept", ["ambulance"]], ["SDRF Delhi Boat 09", "SDRF", ["1 boat"]],
      ["NDRF Team 16-C", "NDRF", ["2 boats"]], ["Civil Defence South 08", "Civil Defence", ["2 trucks"]],
      ["DDMA QRT 05", "DDMA", ["1 inflatable"]], ["Delhi Fire Unit 21", "Fire & Rescue", ["1 boat"]],
    ],
    vadodara: [
      ["NDRF Team 03", "NDRF", ["2 boats"]], ["SDRF Boat 07", "SDRF", ["1 inflatable"]],
      ["Civil Defence 02", "Civil Defence", ["2 trucks"]], ["Fire & Rescue 04", "Fire & Rescue", ["1 boat"]],
      ["NDRF Team 05", "NDRF", ["3 boats"]], ["SDRF Boat 11", "SDRF", ["1 boat"]],
      ["VMC QRT 01", "Municipal", ["pump", "1 truck"]], ["Medical QRT Akota", "Health Dept", ["ambulance"]],
      ["Civil Defence 06", "Civil Defence", ["1 truck"]], ["Fire & Rescue 09", "Fire & Rescue", ["1 boat"]],
      ["NDRF Team 08", "NDRF", ["2 boats"]], ["SDRF Boat 14", "SDRF", ["1 inflatable"]],
    ],
  };
  const leads = ["Insp. R. Meena", "SI K. Rathod", "Cdr. P. Nair", "Insp. S. Yadav", "SI A. Khan", "Cdr. M. Das", "Insp. V. Patel", "SI N. Iyer"];

  for (const regionId of ["vadodara", "delhi"]) {
    const areas = AREAS[regionId];
    // Hand-authored queue matching the command-center reference for Vadodara.
    const curated: [number, number, Partial<Incident>][] =
      regionId === "vadodara"
        ? [
            [0, 0, { title: "6 people trapped on rooftop (incl. 2 elderly)", peopleTrapped: 6, vulnerable: ["elderly"], severity: "CRITICAL" }],
            [1, 1, { title: "Medical emergency: Pregnant woman trapped", severity: "HIGH" }],
            [2, 2, { title: "Food & clean water shortage (12 residents)", peopleAffected: 12, severity: "MEDIUM" }],
            [3, 3, { title: "Water level rising, isolated apartment", severity: "HIGH" }],
          ]
        : [
            [0, 0, { title: "8 people trapped near Yamuna Bazaar ghat", peopleTrapped: 8, vulnerable: ["elderly", "children"], severity: "CRITICAL" }],
            [2, 1, { title: "Medical emergency: dialysis patient stranded", severity: "HIGH" }],
            [3, 4, { title: "Relief camp running low on drinking water", severity: "MEDIUM" }],
            [5, 3, { title: "Shastri Park lanes flooded, residents isolated", severity: "HIGH" }],
          ];
    curated.forEach(([ai, ti, ov], k) => {
      const inc = mkIncident(regionId, areas[ai], TEMPLATES[ti], 6 + k * 7, ov);
      inc.priority.recommendation = `Recommended ${inc.severity.toLowerCase()} priority`;
      if (k === 1) inc.evidence.push({ id: `${inc.id}-ev`, type: "voice", label: "Emergency call audio verified", verified: true });
      incidents.push(inc);
    });
    for (let i = 0; i < 60; i++) incidents.push(mkIncident(regionId, pick(areas), pick(TEMPLATES), int(15, 60 * 70)));

    agencies[regionId].forEach(([name, agency, equipment], i) => {
      const a = areas[i % areas.length];
      teams.push({
        id: `T-${regionId.slice(0, 3).toUpperCase()}-${String(i + 1).padStart(2, "0")}`,
        name, agency, regionId, area: a[0], lat: a[1] + 0.004, lng: a[2] - 0.004,
        personnel: int(5, 12), equipment, status: i % 5 === 4 ? "STANDBY" : "AVAILABLE", lead: pick(leads),
        contact: "+91-XXXXX-X" + int(1000, 9999),
      });
    });

    // Lifecycle: verify, assign and complete a share of incidents so every page has history.
    const regionIncidents = incidents.filter((x) => x.regionId === regionId).sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
    const regionTeams = teams.filter((t) => t.regionId === regionId);
    const older = regionIncidents.slice(10);
    older.forEach((inc, idx) => {
      if (idx % 9 === 0) {
        inc.verification = "REJECTED"; inc.status = "REJECTED"; inc.aiReview = "REJECTED";
        inc.timeline.push({ at: iso(10, now), label: "Rejected after verification call", by: "Dr. A. Sharma" });
        return;
      }
      inc.verification = "VERIFIED"; inc.aiReview = idx % 7 === 0 ? "OVERRIDDEN" : "APPROVED";
      inc.status = "VERIFIED";
      inc.timeline.push({ at: inc.reportedAt, label: "Verified by command center", by: "Dr. A. Sharma" });
      if (idx % 3 !== 2) {
        const team = regionTeams[idx % regionTeams.length];
        const m: Mission = {
          id: `M-${inc.id.slice(3)}`, incidentId: inc.id, teamId: team.id, status: "COMPLETED",
          assignedAt: inc.reportedAt, updatedAt: inc.reportedAt, resourceRequests: [],
          outcome: { rescued: inc.peopleTrapped || int(2, 8), notes: "Residents moved to relief shelter.", at: inc.reportedAt },
        };
        missions.push(m);
        inc.status = "RESOLVED"; inc.missionId = m.id; inc.assignedTeamId = team.id;
        inc.timeline.push({ at: inc.reportedAt, label: `Mission completed by ${team.name}`, by: team.name });
      }
    });
    // Active missions in the dispatch table.
    const active: [number, "ASSIGNED" | "EN_ROUTE" | "ON_SCENE"][] = [[4, "EN_ROUTE"], [5, "EN_ROUTE"], [6, "ON_SCENE"], [7, "ASSIGNED"], [8, "ON_SCENE"]];
    active.forEach(([incIdx, status], k) => {
      const inc = regionIncidents[incIdx];
      const team = regionTeams[k];
      inc.verification = "VERIFIED"; inc.aiReview = "APPROVED";
      inc.status = status === "ASSIGNED" ? "ASSIGNED" : status;
      const m: Mission = { id: `M-${inc.id.slice(3)}`, incidentId: inc.id, teamId: team.id, status, assignedAt: iso(30 + k * 10, now), updatedAt: iso(10, now), resourceRequests: [] };
      missions.push(m);
      inc.missionId = m.id; inc.assignedTeamId = team.id;
      team.status = status; team.missionId = m.id; team.lat = inc.lat + 0.006; team.lng = inc.lng - 0.004; team.area = inc.area;
      inc.timeline.push({ at: m.assignedAt, label: `Assigned to ${team.name}`, by: "Dr. A. Sharma" });
    });

    const rp = regionId.slice(0, 3).toUpperCase();
    const depot = regionId === "delhi" ? "Shahdara Central Depot" : "Vadodara Central Depot";
    const res: [string, Resource["category"], string, number, number, number][] = [
      ["Rescue Boats", "BOATS", "boats", 24, 18, 4],
      ["Ambulances & Medical Units", "MEDICAL", "units", 14, 11, 3],
      ["Emergency Food Packs", "FOOD", "packs", 2500, 1820, 400],
      ["Clean Drinking Water", "WATER", "litres", 6000, 4200, 1000],
      ["Life Jackets & Kits", "SAFETY", "kits", 450, 310, 80],
      ["Rescue Equipment Sets", "EQUIPMENT", "sets", 60, 34, 10],
    ];
    res.forEach(([name, category, unit, total, allocated, low], i) => {
      const r: Resource = { id: `R-${rp}-${i + 1}`, regionId, name, category, unit, total, allocated, depot, lowThreshold: low };
      resources.push(r);
      const activeMissions = missions.filter((m) => teams.find((t) => t.id === m.teamId)?.regionId === regionId && m.status !== "COMPLETED");
      allocations.push({ id: `A-${rp}-${i + 1}`, resourceId: r.id, quantity: allocated, status: "ACTIVE", at: iso(120 + i * 15, now), by: "Dr. A. Sharma", missionId: activeMissions[i % activeMissions.length]?.id, note: "Opening deployment" });
    });

    const shelterSpots = regionId === "delhi"
      ? [["Mayur Vihar Relief Camp", 3], ["Geeta Colony Govt. School", 4], ["Burari Community Hall", 10], ["Shastri Park Night Shelter", 5]]
      : [["Akota Community Hall", 0], ["Sayajigunj School Camp", 1], ["Karelibaug Relief Centre", 3], ["Manjalpur Dharamshala", 2]];
    shelterSpots.forEach(([name, ai], i) => {
      const a = areas[ai as number];
      const capacity = [300, 220, 180, 120][i];
      shelters.push({
        id: `S-${rp}-${i + 1}`, regionId, name: `${name} (Demo)`, area: a[0], lat: a[1] - 0.005, lng: a[2] + 0.006,
        capacity, occupancy: Math.round(capacity * [0.4, 0.85, 1, 0.55][i]),
        facilities: ["Drinking water", "Food", "First aid", "Women's area"].slice(0, 2 + (i % 3)),
        status: i === 2 ? "FULL" : "OPEN", verified: i !== 3,
      });
    });

    // Simulated call log
    for (let i = 0; i < 14; i++) {
      const inc = regionIncidents[i];
      const lang = pick(["Hindi", "Gujarati", "English", "Hinglish"]);
      calls.push({
        id: `C-${rp}-${300 + i}`, regionId, direction: i % 4 === 3 ? "OUTBOUND" : "INBOUND",
        caller: `+91 9•••• ••${int(100, 999)}`, language: regionId === "delhi" && lang === "Gujarati" ? "Hindi" : lang,
        durationSec: int(45, 420), status: i % 5 === 4 ? "MISSED" : i < 5 ? "NEEDS_REVIEW" : "COMPLETED",
        at: iso(5 + i * 23, now),
        transcript: [
          { speaker: "agent", text: "नमस्ते, JeevanSetu AI. आप कहाँ से बोल रहे हैं? (Simulated)" },
          { speaker: "caller", text: `${inc.area} से। ${inc.description}` },
          { speaker: "agent", text: "कितने लोग आपके साथ हैं? कोई घायल है?" },
          { speaker: "caller", text: `${inc.peopleAffected ?? "कुछ"} लोग हैं।` },
          { speaker: "agent", text: "आपकी जानकारी दर्ज कर ली गई है। एक कर्मचारी इसकी समीक्षा करेगा। तुरंत खतरे में 112 पर कॉल करें।" },
        ],
        extracted: { location: inc.area, people: inc.peopleAffected ?? undefined, injuries: inc.injuries ?? undefined, need: inc.category.replace(/_/g, " ").toLowerCase() },
        linkedIncidentId: i % 5 === 4 ? undefined : inc.id, reviewed: i >= 5, simulated: true,
      });
    }

    // Potential duplicate groups (simulated reports from the same location)
    for (let g = 0; g < 4; g++) {
      const base = regionIncidents[g];
      const dup = mkIncident(regionId, [base.area, base.lat, base.lng], TEMPLATES.find((t) => t.cat === base.category) ?? TEMPLATES[0], 3 + g * 4);
      dup.lat = base.lat + 0.0012; dup.lng = base.lng - 0.0009;
      dup.description = `${base.description} (reported separately by a neighbour)`;
      incidents.push(dup);
      fusion.push({
        id: `F-${rp}-${g + 1}`, regionId, incidentIds: [base.id, dup.id],
        textSimilarity: 0.62 + g * 0.05, distanceM: 140 + g * 35, timeDiffMin: 8 + g * 5, score: 0.71 + g * 0.04,
        explanation: `Both reports describe ${base.category.replace(/_/g, " ").toLowerCase()} in ${base.area}, within ${140 + g * 35} m and ${8 + g * 5} minutes of each other.`,
        status: "PENDING",
      });
    }
  }

  const notifications: AppNotification[] = [
    ...incidents.filter((i) => i.status === "REPORTED" && i.severity === "CRITICAL").slice(0, 8).map((i, k) => ({
      id: `N-${k}`, category: "incident" as const, title: `Critical incident ${i.id}`, body: `${i.title} — ${i.area}`,
      at: i.reportedAt, read: false, link: `/admin/incidents?open=${i.id}`, audience: "ADMIN" as const,
    })),
    ...fusion.slice(0, 3).map((f, k) => ({
      id: `NF-${k}`, category: "fusion" as const, title: "Potential duplicate reports", body: f.explanation,
      at: iso(20 + k, now), read: false, link: "/admin/fusion", audience: "ADMIN" as const,
    })),
    { id: "N-sys", category: "system", title: "Demonstration mode", body: "Operational records on this console are simulated.", at: iso(300, now), read: true, audience: "ALL" },
  ];
  audit.push({ id: "AU-0", at: iso(400, now), actor: "System", action: "demo.seed", entity: "dataset", detail: "Simulated demonstration dataset loaded" });

  return {
    version: 3, incidents, teams, missions, resources, allocations, shelters, calls, fusion, notifications, audit,
    analyses: [], seq,
    settings: {
      profile: { name: "Dr. A. Sharma", email: "admin.demo@example.com", phone: "+91-XXXXX-X0000", designation: "State Coordinator" },
      notifications: { incidents: true, assignments: true, resources: true, fusion: true, sound: false },
      accessibility: { reduceMotion: false, largeText: false, highContrast: false },
      chatbot: { suggestions: true, autoOpenOnReport: false },
      voice: { rate: 1, autoSpeak: true },
      privacy: { shareLocation: true, storeDrafts: true },
    },
  };
}

export const ACTIVE_STATUSES: IncidentStatus[] = ["REPORTED", "VERIFIED", "ASSIGNED", "EN_ROUTE", "ON_SCENE"];
