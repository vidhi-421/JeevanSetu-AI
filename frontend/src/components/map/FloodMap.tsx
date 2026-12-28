import "leaflet/dist/leaflet.css";
import "react-leaflet-cluster/dist/assets/MarkerCluster.css";
import "react-leaflet-cluster/dist/assets/MarkerCluster.Default.css";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { GeoJSON, MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents, ScaleControl } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import L from "leaflet";
import { Crosshair, Home, Layers, Maximize2, Minimize2, Minus, Plus, Route, Waves } from "lucide-react";
import type { Incident, Shelter, Team } from "@/data/types";
import { FLOOD_ZONES } from "@/data/floodZones";
import { cn, fmtDistance, haversineM, timeAgo, titleCase } from "@/lib/utils";
import { incidentIcon, pickIcon, shelterIcon, teamIcon } from "./icons";

export interface FloodMapProps {
  center: [number, number];
  zoom: number;
  regionId: string;
  incidents?: Incident[];
  teams?: Team[];
  shelters?: Shelter[];
  selectedId?: string | null;
  onSelectIncident?: (id: string) => void;
  onPick?: (lat: number, lng: number) => void;
  picked?: [number, number] | null;
  route?: { from: [number, number]; to: [number, number]; label?: string } | null;
  labelIds?: string[];
  className?: string;
  showLayerPanel?: boolean;
  showLegend?: boolean;
  cluster?: boolean;
  footerNote?: ReactNode;
  flyTo?: [number, number] | null;
}

function Recenter({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    map.flyTo(center, zoom, { duration: 0.8 });
  }, [center[0], center[1], zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function FlyTo({ target }: { target?: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo(target, Math.max(map.getZoom(), 14), { duration: 0.6 });
  }, [target?.[0], target?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function ClickPicker({ onPick }: { onPick?: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick?.(e.latlng.lat, e.latlng.lng) });
  return null;
}

function Controls({ fullscreen, toggleFullscreen, home }: { fullscreen: boolean; toggleFullscreen: () => void; home: [number, number] }) {
  const map = useMap();
  const [locating, setLocating] = useState(false);
  const btn = "grid size-8 place-items-center bg-white text-ink hover:bg-canvas border-line";
  const stop = (e: React.MouseEvent) => {
    e.stopPropagation();
    L.DomEvent.stopPropagation(e.nativeEvent);
  };
  return (
    <>
      <div className="absolute right-3 top-3 z-[500]" onClick={stop} onDoubleClick={stop}>
        <button type="button" onClick={toggleFullscreen} className={cn(btn, "rounded-lg border shadow-card")} aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen map"}>
          {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </button>
      </div>
      <div className="absolute right-3 bottom-12 z-[500] flex flex-col gap-2" onClick={stop} onDoubleClick={stop}>
        <button
          type="button"
          aria-label="Show my location"
          className={cn(btn, "rounded-lg border shadow-card", locating && "text-accent")}
          onClick={() => {
            if (!navigator.geolocation) return;
            setLocating(true);
            navigator.geolocation.getCurrentPosition(
              (p) => {
                setLocating(false);
                map.flyTo([p.coords.latitude, p.coords.longitude], 15);
              },
              () => setLocating(false),
              { enableHighAccuracy: true, timeout: 10000 },
            );
          }}
        >
          <Crosshair className="size-4" />
        </button>
        <button type="button" aria-label="Reset view" className={cn(btn, "rounded-lg border shadow-card")} onClick={() => map.flyTo(home, 12)}>
          <Home className="size-4" />
        </button>
        <div className="flex flex-col rounded-lg border border-line overflow-hidden shadow-card">
          <button type="button" aria-label="Zoom in" className={btn} onClick={() => map.zoomIn()}><Plus className="size-4" /></button>
          <button type="button" aria-label="Zoom out" className={cn(btn, "border-t")} onClick={() => map.zoomOut()}><Minus className="size-4" /></button>
        </div>
      </div>
    </>
  );
}

export function FloodMap({
  center, zoom, regionId, incidents = [], teams = [], shelters = [], selectedId, onSelectIncident, onPick, picked, route,
  labelIds = [], className, showLayerPanel = true, showLegend = true, cluster = true, footerNote, flyTo,
}: FloodMapProps) {
  const [layers, setLayers] = useState({ zones: true, shelters: true, routes: true, teams: true });
  const [fullscreen, setFullscreen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    const t = setTimeout(() => mapRef.current?.invalidateSize(), 220);
    document.body.style.overflow = fullscreen ? "hidden" : "";
    return () => clearTimeout(t);
  }, [fullscreen]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFullscreen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const zones = useMemo(() => ({ ...FLOOD_ZONES, features: FLOOD_ZONES.features.filter((f) => f.properties.regionId === regionId) }), [regionId]);
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const missionRoutes = useMemo(
    () => incidents.filter((i) => i.assignedTeamId && ["ASSIGNED", "EN_ROUTE"].includes(i.status)).map((i) => ({ inc: i, team: teamById.get(i.assignedTeamId!) })).filter((r) => r.team),
    [incidents, teamById],
  );

  const incidentMarkers = incidents.map((i) => (
    <Marker
      key={i.id}
      position={[i.lat, i.lng]}
      icon={incidentIcon(i.severity, i.id === selectedId, labelIds.includes(i.id) || i.id === selectedId ? `${i.id}<br/><span style="font-weight:400;color:#64748B">${i.area}</span>` : undefined)}
      eventHandlers={{ click: () => onSelectIncident?.(i.id) }}
      zIndexOffset={i.id === selectedId ? 1000 : i.severity === "CRITICAL" ? 500 : 0}
      keyboard
      title={`${i.id} ${i.title}`}
    >
      <Popup>
        <div className="min-w-52">
          <div className="flex items-center justify-between gap-2">
            <strong>{i.id} — {i.area}</strong>
            <span style={{ color: i.severity === "CRITICAL" ? "#DC2626" : "#D97706" }} className="text-[10px] font-bold">{i.severity}</span>
          </div>
          <div className="mt-1">{i.title}</div>
          <div className="mt-1 text-[11px] text-muted">{titleCase(i.status)} · {timeAgo(i.reportedAt)} · {i.simulated ? "Simulated" : "Backend-confirmed"}</div>
        </div>
      </Popup>
    </Marker>
  ));

  return (
    <div
      ref={wrapRef}
      className={cn("relative overflow-hidden", fullscreen ? "fixed inset-0 z-[900] bg-white" : "rounded-[10px]", className)}
    >
      <MapContainer
        center={center}
        zoom={zoom}
        zoomControl={false}
        className="h-full w-full"
        ref={mapRef}
        attributionControl
        preferCanvas={false}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          referrerPolicy="strict-origin-when-cross-origin"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
        />
        <Recenter center={center} zoom={zoom} />
        <FlyTo target={flyTo} />
        <ScaleControl position="bottomleft" imperial={false} />
        {onPick && <ClickPicker onPick={onPick} />}
        {layers.zones && (
          <GeoJSON
            key={regionId}
            data={zones}
            style={(f) => ({ color: "#3B82C4", weight: 1, fillColor: f?.properties.level === "high" ? "#5AA3D8" : "#9CCAE8", fillOpacity: 0.32, dashArray: "4 3" })}
            onEachFeature={(f, layer) => layer.bindTooltip(f.properties.name, { sticky: true })}
          />
        )}
        {cluster ? (
          <MarkerClusterGroup chunkedLoading maxClusterRadius={38} showCoverageOnHover={false} disableClusteringAtZoom={15}>
            {incidentMarkers}
          </MarkerClusterGroup>
        ) : (
          incidentMarkers
        )}
        {layers.teams &&
          teams.map((t) => (
            <Marker key={t.id} position={[t.lat, t.lng]} icon={teamIcon(!!t.missionId)} title={t.name}>
              <Tooltip direction="top" offset={[0, -10]}>
                <strong>{t.name}</strong> · {titleCase(t.status)} · {t.personnel} personnel
              </Tooltip>
            </Marker>
          ))}
        {layers.shelters &&
          shelters.map((s) => (
            <Marker key={s.id} position={[s.lat, s.lng]} icon={shelterIcon(s.status !== "OPEN")} title={s.name}>
              <Popup>
                <strong>{s.name}</strong>
                <div className="text-xs mt-1">Occupancy {s.occupancy}/{s.capacity} · {s.status}</div>
                <div className="text-[11px] text-muted">{s.verified ? "Administrator-verified" : "Unverified listing"}</div>
              </Popup>
            </Marker>
          ))}
        {layers.routes &&
          missionRoutes.map(({ inc, team }) => (
            <Polyline key={inc.id} positions={[[team!.lat, team!.lng], [inc.lat, inc.lng]]} pathOptions={{ color: "#1D444E", weight: 2.5, dashArray: "6 6", opacity: 0.8 }}>
              <Tooltip sticky>{team!.name} → {inc.id} · {fmtDistance(haversineM([team!.lat, team!.lng], [inc.lat, inc.lng]))} straight-line · route not verified safe</Tooltip>
            </Polyline>
          ))}
        {route && (
          <Polyline positions={[route.from, route.to]} pathOptions={{ color: "#142D38", weight: 3.5, dashArray: "8 6" }}>
            <Tooltip permanent direction="center" className="!text-[11px]">
              {route.label ?? ""} {fmtDistance(haversineM(route.from, route.to))} (straight-line, not a verified safe route)
            </Tooltip>
          </Polyline>
        )}
        {picked && <Marker position={picked} icon={pickIcon} />}
        <Controls fullscreen={fullscreen} toggleFullscreen={() => setFullscreen((f) => !f)} home={center} />
      </MapContainer>

      {showLayerPanel && (
        <div className="absolute left-3 top-3 z-[500] glass rounded-[10px] border border-line shadow-card p-1.5 text-[12.5px]">
          {(
            [
              ["zones", "Inundation", Waves],
              ["shelters", "Relief Camps", Home],
              ["routes", "Rescue Routes", Route],
              ["teams", "Rescue Teams", Layers],
            ] as const
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              aria-pressed={layers[k]}
              onClick={() => setLayers((l) => ({ ...l, [k]: !l[k] }))}
              className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-white", !layers[k] && "text-muted line-through decoration-slate-300")}
            >
              <Icon className="size-3.5" /> {label}
            </button>
          ))}
        </div>
      )}

      {showLegend && (
        <div className="absolute inset-x-0 bottom-0 z-[500] flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-white/95 px-3 py-1.5 text-[11.5px] text-ink">
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-critical" />Critical Incident</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-warning" />High Priority</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-success" />Rescue Team</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#2B6CB0]" />Relief Camp</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm border border-[#3B82C4] bg-[#9CCAE8]" />Inundated Zone (simulated)</span>
          <span className="ml-auto text-muted hidden md:inline">{footerNote ?? "Map data © OpenStreetMap · Markers & zones: Simulated Demo Data"}</span>
        </div>
      )}
    </div>
  );
}
