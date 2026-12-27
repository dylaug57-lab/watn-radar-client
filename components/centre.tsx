"use client";

import { Fragment, useState } from "react";
import { Pane, Polygon, Marker, Tooltip, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";

// turns a point on your sector picture into a map position
function geo(px: number, py: number): [number, number] {
  const x = px / 1000, y = py / 1000;
  return [
    60.956 + 1.202 * x - 11.29 * y + 0.149 * x * y - 0.5 * x * x - 1.585 * y * y,
    -10.27 + 16.38 * x - 1.943 * y + 6.769 * x * y + 2.775 * x * x - 1.705 * y * y,
  ];
}

const AREAS = [
  {
    code: "EGTT-S", name: "London South Control", freq: "129.430", colour: "#57a639",
    covers: "Dover, Worthing, Berry Head", label: [350, 880],
    outline: "558,830 528,860 513,828 381,804 353,805 270,786 266,759 167,835 156,1006 470,923 560,920 611,886 645,920 671,896 648,868 658,858 642,836 669,825 667,804 595,803",
  },
  {
    code: "EGTT-N", name: "London North Control", freq: "132.605", colour: "#57a639",
    covers: "Brecon, Clacton, Daventry, London", label: [500, 750],
    outline: "638,725 557,727 525,677 470,669 443,692 298,666 293,733 266,759 270,786 353,805 381,804 513,828 517,842 528,860 595,803 667,804 699,715 656,710",
  },
  {
    code: "EGPX-S", name: "Scottish South Control", freq: "134.775", colour: "#57a639",
    covers: "Lakes, North Sea, Rathlin, Humber", label: [560, 640],
    outline: "118,538 302,608 298,666 443,692 470,669 525,677 557,727 638,725 656,710 699,715 784,505 780,464 722,476 572,490 510,516 580,598 445,603 433,584 393,584 393,577 297,475 312,448 111,382 97,543",
  },
  {
    code: "EGPX-N", name: "Scottish North Control", freq: "129.225", colour: "#57a639",
    covers: "Deancross, Montrose, Central, Tyne, Moray, Hebrides", label: [430, 260],
    outline: "148,32 111,382 312,448 297,475 393,577 393,584 433,584 445,603 580,598 510,516 572,490 722,476 780,464 766,345 539,124 535,44 322,44",
  },
];

const SHAPES = AREAS.map((a) => ({
  ...a,
  at: geo(a.label[0], a.label[1]),
  line: a.outline.split(" ").map((p) => {
    const [x, y] = p.split(",").map(Number);
    return geo(x, y);
  }),
  icon: L.divIcon({
    className: "",
    html: `<div style="width:64px;line-height:22px;text-align:center;background:${a.colour};color:#fff;border-radius:3px;font:700 13px sans-serif">${a.code}</div>`,
    iconSize: [64, 22],
  }),
}));

export default function Centre() {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });

  if (zoom >= 10) return null; // hide when zoomed in on an airport

  return (
    <>
      <Pane name="centres" style={{ zIndex: 300 }}>
        {SHAPES.map((s) => (
          <Polygon key={s.code} positions={s.line} interactive={false}
            pathOptions={{ color: s.colour, weight: 2, fillColor: s.colour, fillOpacity: 0.13 }} />
        ))}
      </Pane>
      {SHAPES.map((s) => (
        <Fragment key={s.code}>
          <Marker position={s.at} icon={s.icon}>
            <Tooltip direction="auto" opacity={1} className="wr-card">
              <h3>{s.name}</h3>
              <div className="body">
                <b>{s.code}</b><span className="freq">{s.freq}</span>
                <div>Covers: {s.covers}</div>
                <div>Demo Controller (C1)</div>
                <div>Time online: 00:45</div>
              </div>
            </Tooltip>
          </Marker>
        </Fragment>
      ))}
    </>
  );
}