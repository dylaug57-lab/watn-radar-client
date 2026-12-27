
"use client";

import dynamic from "next/dynamic";
import { Barlow } from "next/font/google";
import { useEffect, useState } from "react";
import { Aircraft, aircraftData } from "./components/aircraft";
import FlightPanel from "./components/FlightPanel";
import DepartureBoard from "./components/departureboard";
import type { Airport } from "./components/RadarMap";
import "./radar.css";
import "./theme.css";
import "./layout.css";

const font = Barlow({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--wr-font",
});

const RadarMap = dynamic(() => import("./components/RadarMap"), {
  ssr: false,
  loading: () => <p className="wr-status">Loading map…</p>,
});

const SETTINGS = [
  ["callsigns", "Plane callsigns"],
  ["labels", "Map labels"],
  ["atc", "ATC symbols"],
  ["ground", "Airport ground map"],
];

export default function Page() {
  const [plane, setPlane] = useState<Aircraft | null>(null);
  const [airport, setAirport] = useState<Airport | null>(null);
  const [time, setTime] = useState("--:--:--");
  const [tab, setTab] = useState("Network");
  const [hidden, setHidden] = useState<string[]>([]);

  useEffect(() => {
    const tick = () => setTime(new Date().toISOString().slice(11, 19));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const open = plane !== null;

  useEffect(() => {
    const id = setTimeout(() => window.dispatchEvent(new Event("resize")), 50);
    return () => clearTimeout(id);
  }, [open]);

  const showPlane = (a: Aircraft) => {
    setPlane(a);
    setAirport(null);
  };

  const toggle = (key: string) =>
    setHidden((h) =>
      h.includes(key) ? h.filter((k) => k !== key) : [...h, key]
    );

  const classes = [
    "wr-app",
    font.variable,
    open ? "has-panel" : "",
    ...hidden.map((k) => `hide-${k}`),
  ];

  return (
    <div className={classes.join(" ")}>
      <header>
        <strong>WATN Radar Client</strong>
        <span>Demo online</span>
        <span>{time} UTC</span>
      </header>

      <nav>
        <div className="wr-tabs">
          {["Network", "Settings"].map((t) => (
            <button
              key={t}
              className={tab === t ? "on" : ""}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === "Network" ? (
          <>
            <div className="wr-stat">
              Pilots connected
              <b>{aircraftData.length}</b>
            </div>
          </>
        ) : (
          <div>
            {SETTINGS.map(([key, name]) => (
              <label key={key} className="wr-row">
                {name}
                <input
                  type="checkbox"
                  checked={!hidden.includes(key)}
                  onChange={() => toggle(key)}
                />
              </label>
            ))}
          </div>
        )}
      </nav>

      <main>
        <RadarMap
          selected={plane?.id}
          onSelect={showPlane}
          onAirport={setAirport}
        />
      </main>

      {plane && (
        <aside>
          <FlightPanel
            key={plane.id}
            plane={plane}
            onClose={() => setPlane(null)}
          />
        </aside>
      )}

      <footer>
        World Air Traffic Network. Demonstration traffic, not live.
      </footer>

      {airport && (
        <DepartureBoard
          key={airport.key}
          code={airport.code}
          name={airport.name}
          time={time}
          onClose={() => setAirport(null)}
          onFlight={showPlane}
        />
      )}
    </div>
  );
}
