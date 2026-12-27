"use client";

import { useState } from "react";

// Add your events here. Date is year-month-day. These two are examples.
const EVENTS = [
  { date: "2026-12-29", time: "19:00Z", title: "Manchester to Heathrow fly-in" },
  { date: "2027-01-09", time: "18:00Z", title: "UK night ops" },
];

const CSS = `
.cal-open, .cal { position: fixed; z-index: 2000; background: #0d1f42; color: #e6efff; border: 1px solid #2f7df6; border-radius: 8px; }
.cal-open { top: 10px; right: 112px; height: 32px; padding: 0 10px; cursor: pointer; }
.cal { top: 52px; right: 12px; width: 300px; max-height: 80vh; overflow: auto; padding: 12px; }
.cal button { color: inherit; cursor: pointer; }
.cal-head { display: flex; justify-content: space-between; margin-bottom: 8px; }
.cal-head button { background: none; border: 0; padding: 0 10px; }
.cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; text-align: center; }
.cal-grid .on { background: #1d5fd1; color: #fff; border-radius: 6px; }
.cal p { border-top: 1px solid #2f7df6; padding-top: 8px; margin-top: 8px; }
:root[data-theme="light"] :is(.cal-open, .cal) { background: #fff; color: #112445; }
`;

export default function EventCalendar() {
  const [month, setMonth] = useState<Date | null>(null);

  const thisMonth = () => new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const y = month?.getFullYear() ?? 0;
  const m = month?.getMonth() ?? 0;
  const key = `${y}-${String(m + 1).padStart(2, "0")}`;
  const events = EVENTS.filter((e) => e.date.startsWith(key)).sort((a, b) => a.date.localeCompare(b.date));
  const blanks = (new Date(y, m, 1).getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();

  return (
    <>
      <style>{CSS}</style>
      <button type="button" className="cal-open" onClick={() => setMonth(month ? null : thisMonth())}>
        📅 Events
      </button>
      {month && (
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
              const date = `${key}-${String(i + 1).padStart(2, "0")}`;
              return <span key={date} className={events.some((e) => e.date === date) ? "on" : ""}>{i + 1}</span>;
            })}
          </div>
          {events.length === 0 && <p>No events this month.</p>}
          {events.map((e) => (
            <p key={e.date + e.title}>
              <b>{Number(e.date.slice(8))}, {e.time}</b><br />{e.title}
            </p>
          ))}
        </div>
      )}
    </>
  );
}
