"use client";

import { useEffect, useState } from "react";
import { MapContainer, GeoJSON, Pane, CircleMarker, Tooltip, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import type { Aircraft } from "./aircraft";
import Traffic from "./traffic";
import Atc from "./atc";
import Airfield from "./airfield";
import Centre from "./centre";

const DATA_URL = "https://davidmegginson.github.io/ourairports-data/airports.csv";
const LAND_URL = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson";

const TYPES: Record<string, { show: number; label: number; size: number; colour: string }> = {
  large_airport: { show: 4, label: 6, size: 6, colour: "#7fd4ff" },
  medium_airport: { show: 7, label: 9, size: 5, colour: "#c3d2df" },
  small_airport: { show: 9, label: 11, size: 4, colour: "#8796a5" },
  seaplane_base: { show: 11, label: 12, size: 4, colour: "#8796a5" },
  heliport: { show: 11, label: 12, size: 4, colour: "#f0b85b" },
};

export type Airport = { key: string; name: string; code: string; type: string; lat: number; lng: number };

function Land() {
  const [land, setLand] = useState<any>(null);

  useEffect(() => {
    fetch(LAND_URL)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(setLand)
      .catch(() => console.warn("Land outlines didn't load"));
  }, []);

  return (
    <Pane name="land" style={{ zIndex: 250 }}>
      {land && <GeoJSON data={land} interactive={false}
        style={{ color: "#24406e", weight: 1, fillColor: "#112445", fillOpacity: 1 }} />}
    </Pane>
  );
}

function splitLine(line: string) {
  const out: string[] = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') { cur += '"'; i++; }
      else quoted = !quoted;
    } else if (c === "," && !quoted) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

function parseAirports(csv: string): Airport[] {
  const [head, ...rows] = csv.split(/\r?\n/);
  const cols = splitLine(head);
  const list: Airport[] = [];
  for (const row of rows) {
    const v = splitLine(row);
    const get = (n: string) => v[cols.indexOf(n)];
    const type = get("type");
    if (!TYPES[type]) continue;
    list.push({
      key: get("ident"), name: get("name"), type,
      code: get("icao_code") || get("gps_code") || get("ident"),
      lat: Number(get("latitude_deg")), lng: Number(get("longitude_deg")),
    });
  }
  return list;
}

function Airports({ onAirport }: { onAirport: (a: Airport) => void }) {
  const [all, setAll] = useState<Airport[]>([]);
  const [status, setStatus] = useState("Loading airports…");
  const [, setMoves] = useState(0);
  const map = useMapEvents({ moveend: () => setMoves((n) => n + 1) });

  useEffect(() => {
    fetch(DATA_URL)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); })
      .then((csv) => { setAll(parseAirports(csv)); setStatus(""); })
      .catch(() => setStatus("Airports didn’t load. Refresh to try again."));
  }, []);

  const zoom = map.getZoom();
  const bounds = map.getBounds();
  const visible = all.filter((a) => zoom >= TYPES[a.type].show && bounds.contains([a.lat, a.lng]));

  return (
    <>
      {visible.map((a) => {
        const t = TYPES[a.type];
        const labelled = zoom >= t.label;
        return (
          <CircleMarker key={`${a.key}-${labelled}`} center={[a.lat, a.lng]} radius={t.size}
            pathOptions={{ color: t.colour, fillColor: t.colour, fillOpacity: 0.8, weight: 1 }}
            eventHandlers={{ click: () => onAirport(a) }}>
            <Tooltip permanent={labelled} direction="right" className="wr-label">
              {labelled ? a.code : `${a.code} ${a.name}`}
            </Tooltip>
          </CircleMarker>
        );
      })}
      <div className="wr-status">{status || `${visible.length} airports in view`}</div>
    </>
  );
}

function Resize() {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 300);
    return () => clearTimeout(t);
  }, [map]);
  return null;
}

type Props = {
  selected?: string;
  onSelect: (a: Aircraft) => void;
  onAirport: (a: Airport) => void;
};

export default function RadarMap({ selected, onSelect, onAirport }: Props) {
  return (
    <MapContainer center={[54.5, -3]} zoom={5} minZoom={4} maxZoom={18}
      zoomControl={false} style={{ position: "absolute", inset: 0, background: "#07111f" }}>
      <Land />
      <Centre />
      <Airfield />
      <Resize />
      <Airports onAirport={onAirport} />
      <Atc />
      <Traffic selected={selected} onSelect={onSelect} />
    </MapContainer>
  );
}