"use client";

import { Fragment, useEffect, useState } from "react";
import { Marker, Circle, Tooltip } from "react-leaflet";
import L from "leaflet";

const URL = "https://davidmegginson.github.io/ourairports-data/airport-frequencies.csv";
const RADIUS = 45000; // approach circle size in metres
const ORANGE = "#ff8c1a";

// DEMO: who is online. APP draws the circle.
const ONLINE: { code: string; city: string; at: [number, number]; on: string[] }[] = [
  { code: "EGCC", city: "Manchester", at: [53.354, -2.275], on: ["CLD", "GND", "TWR", "ATIS", "APP"] },
  { code: "EGLL", city: "Heathrow", at: [51.471, -0.462], on: ["GND", "TWR"] },
  { code: "EGKK", city: "Gatwick", at: [51.148, -0.19], on: ["TWR", "APP"] },
  { code: "EGSS", city: "Stansted", at: [51.885, 0.235], on: ["TWR"] },
];

// letter, callsign ending, name, colour
const TYPES: Record<string, [string, string, string, string]> = {
  CLD: ["D", "DEL", "Clearance Delivery", "#2f7df6"],
  GND: ["G", "GND", "Ground", "#1f9d55"],
  TWR: ["T", "TWR", "Tower", "#d64541"],
  ATIS: ["A", "ATIS", "ATIS", "#c98a00"],
  APP: ["", "APP", "Approach", ORANGE],
};

const ATIS_TEXT = `EGCC ARR ATIS M 0920Z
ARRIVAL RWY 23R
RWY23R CONDITION CODES 5/5/5 WET/WET/WET
DEPTH NR/NR/NR COVERAGE 100%/100%/100%
TRANSITION LEVEL FL60. SINGLE RWY OPERATIONS.
23009KT 9999 VCSH FEW019 SCT039 05/04 Q1017

EGCC DEP ATIS U 0650Z
DEPARTURE RWY 23R
RWY23R CONDITION CODES 5/5/5 WET/WET/WET
19006KT 130V220 9999 -RADZ SCT020 BKN038 04/03 Q1016
ACDM TRIALS H24. REQUEST START IN ACCORDANCE WITH TSAT`;

const CSS = `
.leaflet-tooltip.wr-card { width: 400px; padding: 0; white-space: normal; background: #0d1f42; color: #e6efff; border: 1px solid #2f7df6; border-radius: 8px; font: 14px Bahnschrift, Arial, sans-serif; }
.leaflet-tooltip.wr-card::before { display: none; }
.wr-card h3 { margin: 0; padding: 10px 14px; font-size: 19px; border-bottom: 1px solid #1e3a6e; }
.wr-card .body { padding: 10px 14px; line-height: 1.6; white-space: pre-line; }
.wr-card .freq { color: #4aa8ff; margin-left: 12px; }
`;

const icons = new Map<string, L.DivIcon>();

function icon(key: string, html: string, size: [number, number], anchor: [number, number]) {
  if (!icons.has(key)) {
    icons.set(key, L.divIcon({ className: "", html, iconSize: size, iconAnchor: anchor }));
  }
  return icons.get(key)!;
}

// the top-left point of the circle, where the label sits
function edge([lat, lng]: [number, number]): [number, number] {
  const d = (RADIUS * 0.707) / 111320;
  return [lat + d, lng - d / Math.cos((lat * Math.PI) / 180)];
}

export default function Atc() {
  const [freqs, setFreqs] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch(URL)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); })
      .then((csv) => {
        const found: Record<string, string> = {};
        for (const row of csv.split(/\r?\n/)) {
          const c = row.replace(/"/g, "").split(",");
          const key = `${c[2]}-${c[3]}`;
          if (!found[key]) found[key] = Number(c[c.length - 1]).toFixed(3);
        }
        setFreqs(found);
      })
      .catch(() => console.warn("Frequencies didn't load"));
  }, []);

  const card = (code: string, city: string, type: string) => {
    const [, suffix, name] = TYPES[type];
    return (
      <Tooltip direction="auto" opacity={1} className="wr-card">
        <h3>{city} {name}</h3>
        <div className="body">
          <b>{code}_{suffix}</b>
          <span className="freq">{freqs[`${code}-${type}`] || "loading…"}</span>
          <div>Demo Controller (S2)</div>
          <div>{type === "ATIS" ? ATIS_TEXT : "INITIAL CLIMB ALTITUDE 5000 FEET"}</div>
          <div>Time online: 00:54</div>
        </div>
      </Tooltip>
    );
  };

  return (
    <>
      <style>{CSS}</style>
      {ONLINE.map((a) => {
        const badges = a.on.filter((type) => type !== "APP");
        return (
          <Fragment key={a.code}>
            {a.on.includes("APP") && (
              <>
                <Circle center={a.at} radius={RADIUS} interactive={false}
                  pathOptions={{ color: ORANGE, weight: 2, fill: false }} />
                <Marker position={edge(a.at)}
                  icon={icon(a.code, `<div style="width:48px;line-height:20px;text-align:center;background:#081530;color:${ORANGE};border:2px solid ${ORANGE};font-weight:700">${a.code}</div>`, [52, 24], [26, 12])}>
                  {card(a.code, a.city, "APP")}
                </Marker>
              </>
            )}
            {badges.map((type, i) => {
              const x = badges.length * 10 - i * 20;
              const [letter, , , colour] = TYPES[type];
              return (
                <Marker key={type} position={a.at}
                  icon={icon(`${type}-${x}`, `<div style="background:${colour};color:#fff;width:18px;line-height:18px;text-align:center;border-radius:3px;font-weight:700">${letter}</div>`, [18, 18], [x, -8])}>
                  {card(a.code, a.city, type)}
                </Marker>
              );
            })}
          </Fragment>
        );
      })}
    </>
  );
}