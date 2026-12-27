"use client";

import { useEffect, useState } from "react";
import { Marker, Tooltip } from "react-leaflet";
import L from "leaflet";
import { Aircraft } from "./aircraft";

const SERVER = "ws://localhost:8765";

type Pilot = {
  callsign: string;
  aircraft?: string;
  freqs: number[];
  plan?: { departure?: string; arrival?: string };
  pos?: { lat?: number; lon?: number; alt?: number; gs?: number; hdg?: number };
};

const safe = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function icon(callsign: string, type: string, heading: number, on: boolean) {
  const size = /^(B7[4678]|A3[345])/.test(type) ? 38 : 30;
  return L.divIcon({
    className: on ? "wr-plane on" : "wr-plane",
    html: `<svg width="${size}" height="${size}" viewBox="0 0 64 64" style="transform:rotate(${heading}deg)">
      <path d="M32 2C34.5 2 36 6 36 11V23L60 38V43L36 35V49L44 56V60L32 57L20 60V56L28 49V35L4 43V38L28 23V11C28 6 29.5 2 32 2Z"
      stroke-width="2" stroke-linejoin="round"/></svg><b>${safe(callsign)}</b>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

type Props = { selected?: string; onSelect: (a: Aircraft) => void };

export default function Traffic({ selected, onSelect }: Props) {
  const [pilots, setPilots] = useState<Pilot[]>([]);

  useEffect(() => {
    let ws: WebSocket;
    let retry: ReturnType<typeof setTimeout>;
    let stopped = false;

    function connect() {
      ws = new WebSocket(SERVER);
      ws.onopen = () =>
        ws.send(JSON.stringify({ type: "hello", role: "radar", callsign: "R" + Math.random().toString(36).slice(2, 10) }));
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.type === "traffic") setPilots(m.list);
      };
      ws.onclose = () => {
        if (stopped) return;
        setPilots([]);
        retry = setTimeout(connect, 3000);
      };
    }

    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      ws.close();
    };
  }, []);

  return (
    <>
      {pilots.map((p) => {
        const { lat, lon, alt = 0, gs = 0, hdg = 0 } = p.pos ?? {};
        if (lat == null || lon == null) return null;

        const heading = Math.round((hdg * 180) / Math.PI + 360) % 360;
        const type = p.aircraft ?? "";
        const com1 = p.freqs[0]?.toFixed(3) ?? "-";
        const departure = p.plan?.departure ?? "----";
        const destination = p.plan?.arrival ?? "----";
        const speed = Math.round(gs);
        const height = Math.round(alt);

        const select = () =>
          onSelect({
            id: p.callsign, callsign: p.callsign, aircraftType: type, com1,
            departure, destination, groundspeed: speed, altitude: height,
            latitude: lat, longitude: lon, heading,
          } as unknown as Aircraft);

        return (
          <Marker key={p.callsign} position={[lat, lon]} icon={icon(p.callsign, type, heading, selected === p.callsign)}
            eventHandlers={{ click: select }}>
            <Tooltip direction="right" offset={[22, 0]} opacity={1} className="wr-hover">
              <div className="wr-card-top">
                <b>{p.callsign}</b><span>{type}</span><span>{com1}</span>
              </div>
              <div className="wr-card-row"><b>{departure}</b><span>✈</span><b>{destination}</b></div>
              <div className="wr-card-row">
                <div><small>Speed</small><b>{speed} kts</b></div>
                <div><small>Altitude</small><b>{height} ft</b></div>
              </div>
            </Tooltip>
          </Marker>
        );
      })}
    </>
  );
}