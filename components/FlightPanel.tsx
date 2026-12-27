"use client";

import { useState } from "react";
import type { Aircraft } from "./aircraft";
import "./panel.css";

const PLACES: Record<string, { name: string; at: [number, number] }> = {
  EGSS: { name: "London Stansted", at: [51.885, 0.235] },
  EFHK: { name: "Helsinki Vantaa", at: [60.317, 24.963] },
  EGLL: { name: "London Heathrow", at: [51.471, -0.462] },
  EGCC: { name: "Manchester", at: [53.354, -2.275] },
  EGKK: { name: "London Gatwick", at: [51.148, -0.19] },
  EGAC: { name: "Belfast City", at: [54.618, -5.872] },
  EGAA: { name: "Belfast International", at: [54.657, -6.216] },
  EGAE: { name: "City of Derry", at: [55.043, -7.161] },
};

function distance([a, b]: [number, number], [c, d]: [number, number]) {
  const r = Math.PI / 180;
  const h = Math.sin(((c - a) * r) / 2) ** 2 +
    Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return Math.asin(Math.sqrt(h));
}

export default function FlightPanel({ plane, onClose }: { plane: Aircraft; onClose: () => void }) {
  const [tab, setTab] = useState("General");

  const departure = String(plane.departure ?? "").toUpperCase();
  const destination = String(plane.destination ?? "").toUpperCase();
  const here: [number, number] = [plane.latitude, plane.longitude];
  const from = PLACES[departure]?.at;
  const to = PLACES[destination]?.at;
  const done = from ? distance(from, here) : 0;
  const left = to ? distance(here, to) : 0;
  const percent = from && to && done + left > 0 ? Math.round((done / (done + left)) * 100) : 0;

  const item = (label: string, value: unknown) => (
    <div><span>{label}</span><b>{String(value || "-")}</b></div>
  );

  return (
    <div className="fp">
      <div className="fp-title">
        <b>{plane.callsign}</b>
        <button onClick={onClose} aria-label="Close">✕</button>
      </div>
      <div className="fp-tabs">
        {["General", "Flight plan"].map((t) => (
          <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      {tab === "General" ? (
        <>
          <div className="fp-row">
            <div>
              <b>{plane.pilotName || plane.callsign}</b> <em>{plane.pilotId}</em>
            </div>
          </div>
          <div className="fp-row">
            <div>
              <b>{plane.airline}</b>
              <p>{plane.aircraftType || "Unknown type"} {plane.registration}</p>
            </div>
          </div>
          <div className="fp-route">
            <em>{plane.status}</em>
            <div className="fp-line">
              <b>{departure || "----"}</b>
              <div className="fp-track">
                <div style={{ height: `${percent}%` }}><span>✈</span></div>
              </div>
              <b>{destination || "----"}</b>
            </div>
          </div>
          <div className="fp-data">
            {item("Ground speed", `${plane.groundspeed ?? 0} kts`)}
            {item("Altitude", `${(plane.altitude ?? 0).toLocaleString("en-GB")} ft`)}
            {item("Heading", `${plane.heading ?? 0}°`)}
            {item("Squawk", plane.squawk)}
            {item("COM1", plane.com1)}
          </div>
        </>
      ) : (
        <div className="fp-plan">
          <p><b>{departure || "----"}</b><br />{PLACES[departure]?.name ?? "Unknown airport"}</p>
          <p><b>{destination || "----"}</b><br />{PLACES[destination]?.name ?? "Unknown airport"}</p>
          <p><b>Route</b><br />{plane.route || "-"}</p>
          <p><b>Alternate</b><br />{plane.alternate || "-"}</p>
        </div>
      )}
    </div>
  );
}