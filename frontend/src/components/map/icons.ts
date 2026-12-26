import L from "leaflet";
import type { Severity } from "@/data/types";

export const SEVERITY_COLOR: Record<Severity, string> = { CRITICAL: "#DC2626", HIGH: "#D97706", MEDIUM: "#CA8A04", LOW: "#285C63" };

const alertGlyph = `<path d="M12 7v5m0 3.5v.01" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`;
const boatGlyph = `<path d="M5 13h14l-2 4H7l-2-4Zm7-7v6m0-6 4 4h-4" stroke="#fff" stroke-width="1.8" fill="none" stroke-linejoin="round"/>`;
const homeGlyph = `<path d="M6 11.5 12 7l6 4.5V17H6v-5.5Z" stroke="#fff" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M10.5 17v-3h3v3" stroke="#fff" stroke-width="1.6"/>`;

export function incidentIcon(severity: Severity, selected = false, label?: string) {
  const c = SEVERITY_COLOR[severity];
  const size = selected ? 38 : 30;
  const ring = selected ? `<circle cx="12" cy="11" r="11" fill="${c}" opacity=".18"/>` : "";
  const callout = label
    ? `<div style="position:absolute;left:${size - 2}px;top:2px;background:#fff;border:1px solid #DCE5E7;border-radius:8px;padding:2px 7px;font:600 11px/1.3 system-ui;color:#172B36;white-space:nowrap;box-shadow:0 2px 6px rgb(20 45 56/.15)">${label}</div>`
    : "";
  return L.divIcon({
    className: "js-marker",
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size + 4],
    html: `<div style="position:relative;width:${size}px;height:${size}px">
      <svg viewBox="0 0 24 24" width="${size}" height="${size}" style="filter:drop-shadow(0 2px 3px rgb(20 45 56/.35))">${ring}
        <path d="M12 23s7-6.6 7-12a7 7 0 1 0-14 0c0 5.4 7 12 7 12Z" fill="${c}" stroke="#fff" stroke-width="1.5"/>
        <g transform="translate(0 -1)">${alertGlyph}</g></svg>${callout}</div>`,
  });
}

function circleIcon(fill: string, glyph: string, size = 26) {
  return L.divIcon({
    className: "js-marker",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="filter:drop-shadow(0 1px 2px rgb(20 45 56/.35))"><circle cx="12" cy="12" r="11" fill="${fill}" stroke="#fff" stroke-width="1.6"/>${glyph}</svg>`,
  });
}
export const teamIcon = (busy: boolean) => circleIcon(busy ? "#D97706" : "#15803D", boatGlyph);
export const shelterIcon = (full: boolean) => circleIcon(full ? "#64748B" : "#2B6CB0", homeGlyph);
export const pickIcon = L.divIcon({
  className: "js-marker",
  iconSize: [34, 34],
  iconAnchor: [17, 34],
  html: `<svg viewBox="0 0 24 24" width="34" height="34" style="filter:drop-shadow(0 2px 3px rgb(20 45 56/.4))"><path d="M12 23s7-6.6 7-12a7 7 0 1 0-14 0c0 5.4 7 12 7 12Z" fill="#142D38" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="11" r="3" fill="#6FA8AD"/></svg>`,
});
