"use client";

import { useState } from "react";
import { Aircraft, aircraftData } from "./aircraft";
import "./board.css";

const CITY: Record<string, string> = {
  EGSS: "London Stansted", EFHK: "Helsinki", EGLL: "London Heathrow",
  EGCC: "Manchester", EGKK: "London Gatwick",
};
const OFF: Record<string, string> = { "1": "21:46", "2": "21:30", "3": "21:55" };

type Props = {
  code: string;
  name: string;
  time: string;
  onClose: () => void;
  onFlight: (a: Aircraft) => void;
};

export default function DepartureBoard({ code, name, time, onClose, onFlight }: Props) {
  const [departing, setDeparting] = useState(true);
  const flights = aircraftData.filter((f) =>
    departing ? f.departure === code : f.destination === code);

  return (
    <div className="bd-shade" onClick={onClose}>
      <div className="bd" onClick={(e) => e.stopPropagation()}>
        <div className="bd-head">
          <h2>{departing ? "✈ Departures" : "✈ Arrivals"}</h2>
          <span>{time.slice(0, 5)}</span>
          <button onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="bd-tabs">
          <button className={departing ? "on" : ""} onClick={() => setDeparting(true)}>Departures</button>
          <button className={departing ? "" : "on"} onClick={() => setDeparting(false)}>Arrivals</button>
          <span>{code} {name}</span>
        </div>
        <div className="bd-row bd-cols">
          <span>Time</span><span>{departing ? "To" : "From"}</span><span>Flight</span><span>Status</span>
        </div>
        <div className="bd-rows">
          {flights.map((f) => {
            const other = departing ? f.destination : f.departure;
            return (
              <div key={f.id} className="bd-row" onClick={() => onFlight(f)}>
                <span>{departing ? (OFF[f.id] || "22:10") : f.eta.replace("z", "")}</span>
                <span>{CITY[other] || other}</span>
                <span>{f.callsign}</span>
                <span>{departing ? "Departed" : "En route"}</span>
              </div>
            );
          })}
          {flights.length === 0 && <p>No flights right now.</p>}
        </div>
        <div className="bd-foot">WATN wishes you a safe flight. Times are UTC.</div>
      </div>
    </div>
  );
}