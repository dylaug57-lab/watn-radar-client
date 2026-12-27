"use client";

import { useEffect, useState } from "react";
import { Pane, Polyline, Polygon, Tooltip, useMap, useMapEvents } from "react-leaflet";

const SHOW_AT = 10; // lower number = appears from further out

type Way = {
  id: number;
  tags: { aeroway: string; ref?: string };
  geometry: { lat: number; lon: number }[];
};

export default function Airfield() {
  const [ways, setWays] = useState<Way[]>([]);
  const [view, setView] = useState("");
  const map = useMap();
  useMapEvents({
    moveend: () => {
      const b = map.getBounds();
      setView(map.getZoom() >= SHOW_AT
        ? [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map((n) => n.toFixed(3)).join(",")
        : "");
    },
  });

  useEffect(() => {
    if (!view) return setWays([]);
    const stop = new AbortController();
    const wait = setTimeout(() => {
      const query = `[out:json][timeout:25];way["aeroway"~"^(runway|taxiway|apron|terminal)$"](${view});out geom;`;
      fetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`, { signal: stop.signal })
        .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
        .then((data) => setWays(data.elements))
        .catch(() => console.warn("Taxiways didn't load, move the map to retry"));
    }, 600);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [view]);

  const zoom = map.getZoom();
  const named = new Set<string>();

  return (
    <Pane name="airfield" style={{ zIndex: 350 }}>
      {ways.map((w) => {
        const line = w.geometry.map((p) => [p.lat, p.lon] as [number, number]);
        const type = w.tags.aeroway;
        if (type === "apron" || type === "terminal") {
          return <Polygon key={w.id} positions={line} interactive={false}
            pathOptions={{ stroke: false, fillColor: type === "apron" ? "#1c3157" : "#31528c", fillOpacity: 1 }} />;
        }
        const runway = type === "runway";
        const ref = w.tags.ref;
        const label = !runway && ref && zoom >= 15 && !named.has(ref);
        if (label) named.add(ref);
        const weight = runway ? (zoom >= 13 ? 9 : 4) : (zoom >= 13 ? 2 : 1);
        return (
          <Polyline key={`${w.id}-${label}`} positions={line} interactive={false}
            pathOptions={{ color: runway ? "#c9d6ee" : "#d9a520", weight }}>
            {label && <Tooltip permanent direction="center" className="wr-label">{ref}</Tooltip>}
          </Polyline>
        );
      })}
    </Pane>
  );
}