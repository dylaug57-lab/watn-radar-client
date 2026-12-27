"use client";

import { useEffect, useState } from "react";

// Add events here as "year-month-day". Each line of text is its own paragraph.
const EVENTS: Record<string, { title: string; text: string[] }> = {  "2027-01-10": {
    title: "WATN Early Access",
    text: [
      "On the 10th Of January, WATN is delighted to announce we will be opening early access for our Network. Be advised this will be UK ONLY. We are welcoming all people to try out our network in the UK, and testing for bugs, issues and even giving out suggestions. For more information: Contact support.",
    ],
  },
  "2027-03-21": {
    title: "OPERATION CELTIC CONNECTIONS",
    text: [
      "WATN’s First Official Network Operation | March 2027",
      "Three Airports. One Network. One Sky.",
      "World Air Traffic Network is proud to announce Operation Celtic Connections, marking a historic milestone for our organisation.",
      "Taking place in March 2027, this will be the first time World Air Traffic Network officially runs as an operational flight simulation network.",
      "After months of planning, development and preparation, WATN will finally open its operations to pilots and air traffic controllers for the first time.",
      "To mark this occasion, we will be hosting a dedicated multi-airport event featuring full ATC staffing planned at Belfast City Airport, Belfast International Airport and City of Derry Airport.",
      "This event represents the beginning of WATN’s operational journey and the first opportunity for our members to experience the network in action.",
      "We invite all eligible pilots and authorised controllers to be part of this important moment in WATN’s history.",
    ],
  },
};

const NO_EVENT = "No events are scheduled for this day, if you think this is an error: contact support.";

const CSS = `
:root[data-theme="light"] { color-scheme: light; }
:root[data-theme="light"] .leaflet-container { background: #cfe0f3; }
:root[data-theme="light"] .leaflet-land-pane path { fill: #f4f6f8; stroke: #8fa6c4; }
.theme-switch { position: fixed; top: 10px; right: 12px; z-index: 2000; display: flex; background: #222; border-radius: 8px; }
.theme-switch button { display: flex; align-items: center; justify-content: center; width: 45px; height: 32px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: #fff; cursor: pointer; }
.theme-switch button[aria-pressed="true"] { background: #3b6ce8; }
.cal-open, .cal { position: fixed; z-index: 2000; background: #0d1f42; color: #e6efff; border: 1px solid #2f7df6; border-radius: 8px; }
.cal-open { top: 10px; right: 112px; height: 32px; padding: 0 10px; cursor: pointer; }
.cal { top: 52px; right: 12px; width: 320px; max-height: 80vh; overflow: auto; padding: 12px; }
.cal button { color: inherit; cursor: pointer; background: none; border: 0; padding: 0 10px; }
.cal-head { display: flex; justify-content: space-between; margin-bottom: 8px; }
.cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; text-align: center; }
.cal-grid button { padding: 4px 0; border: 1px solid transparent; border-radius: 6px; }
.cal-grid button.on { background: #1d5fd1; color: #fff; }
.cal-grid button[aria-pressed="true"] { border-color: #4aa8ff; box-shadow: 0 0 0 1px #4aa8ff; }
.cal-info { border-top: 1px solid #2f7df6; margin-top: 8px; line-height: 1.4; }
.cal-info p, .cal-info h3 { margin-top: 8px; }
.cal-info h3 { font-weight: 700; }
:root[data-theme="light"] :is(.cal-open, .cal) { background: #fff; color: #112445; }
`;

const toKey = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

function EventCalendar() {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(new Date(2027, 2, 1));
  const [selected, setSelected] = useState("");

  const y = month.getFullYear();
  const m = month.getMonth();
  const blanks = (new Date(y, m, 1).getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const event = EVENTS[selected];

  function toggle() {
    if (!open) {
      const now = new Date();
      setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
      setSelected(toKey(now.getFullYear(), now.getMonth(), now.getDate()));
    }
    setOpen(!open);
  }

  return (
    <>
      <button type="button" className="cal-open" onClick={toggle}>
        📅 Events
      </button>
      {open && (
        <div className="cal">
          <div className="cal-head">
            <button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(y, m - 1, 1))}>‹</button>
            <b>{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</b>
            <button type="button" aria-label="Next month" onClick={() => setMonth(new Date(y, m + 1, 1))}>›</button>
          </div>
          <div className="cal-grid">
            {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <b key={d}>{d}</b>)}
            {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const date = toKey(y, m, i + 1);
              return (
                <button type="button" key={date} className={EVENTS[date] ? "on" : ""} aria-pressed={selected === date} onClick={() => setSelected(date)}>
                  {i + 1}
                </button>
              );
            })}
          </div>
          <div className="cal-info">
            {event ? (
              <>
                <h3>{event.title}</h3>
                {event.text.map((line) => <p key={line}>{line}</p>)}
              </>
            ) : (
              <p>{NO_EVENT}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState("dark");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("watn-theme") === "light" ? "light" : "dark";
      document.documentElement.dataset.theme = saved;
      setTheme(saved);
    } catch {}
  }, []);

  function choose(next: string) {
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem("watn-theme", next);
    } catch {}
  }

  return (
    <>
      <style>{CSS}</style>
      <EventCalendar />
      <div className="theme-switch">
        <button type="button" aria-label="Dark mode" aria-pressed={theme === "dark"} onClick={() => choose("dark")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M21 14.5A9 9 0 0 1 9.5 3a9 9 0 1 0 11.5 11.5z" />
          </svg>
        </button>
        <button type="button" aria-label="Light mode" aria-pressed={theme === "light"} onClick={() => choose("light")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="4" fill="currentColor" />
            <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19" />
          </svg>
        </button>
      </div>
    </>
  );
}