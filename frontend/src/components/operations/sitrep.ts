import type { Incident, Mission, Region, Resource, Team } from "@/data/types";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Printable situation report built from the shared dataset. */
export function buildSitrep(region: Region, d: { incidents: Incident[]; active: Incident[]; teams: Team[]; missions: Mission[]; resources: Resource[]; kpi: Record<string, number> }) {
  const now = new Date().toLocaleString("en-IN");
  const rows = d.active
    .sort((a, b) => b.priority.score - a.priority.score)
    .slice(0, 25)
    .map((i) => `<tr><td>${i.id}</td><td>${esc(i.area)}</td><td>${i.severity}</td><td>${esc(i.title)}</td><td>${i.status}</td><td>${i.verification}</td></tr>`)
    .join("");
  const res = d.resources.map((r) => `<tr><td>${esc(r.name)}</td><td>${r.allocated}</td><td>${r.total}</td><td>${r.total - r.allocated}</td></tr>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>JeevanSetu SITREP — ${region.city}</title>
<style>body{font:14px system-ui;color:#172B36;margin:32px}h1{font-family:Poppins,system-ui;color:#142D38}table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border:1px solid #DCE5E7;padding:6px 8px;text-align:left}th{background:#F4F7F7}.demo{background:#FEF3C7;padding:8px 12px;border-radius:8px}</style></head><body>
<h1>Situation Report — ${region.city}, ${region.state}</h1><p>Generated ${now} by JeevanSetu AI Rescue Command Center.</p>
<p class="demo"><strong>DEMONSTRATION:</strong> figures are computed from simulated demo records and must not be used for operational decisions.</p>
<h2>Summary</h2><ul><li>Active incidents: ${d.kpi.active}</li><li>Critical emergencies: ${d.kpi.critical}</li><li>Available rescue teams: ${d.kpi.availableTeams} (deployed ${d.kpi.deployedTeams})</li><li>People rescued (reported by teams): ${d.kpi.rescued}</li></ul>
<h2>Top active incidents</h2><table><tr><th>ID</th><th>Area</th><th>Severity</th><th>Description</th><th>Status</th><th>Verification</th></tr>${rows}</table>
<h2>Resources</h2><table><tr><th>Resource</th><th>Allocated</th><th>Total</th><th>Available</th></tr>${res}</table>
<p>All AI prioritisation shown is decision support and requires human sign-off.</p></body></html>`;
}
