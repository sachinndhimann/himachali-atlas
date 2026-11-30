import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useAtlas } from "../data";
import type { Place } from "../types";
import SaveButton from "../components/SaveButton";

const HIMACHAL: L.LatLngBoundsExpression = [[30.4, 75.6], [33.2, 79.0]];

function fmt(p: Place) {
  if (p.kind === "point") return `${p.lat?.toFixed(3)}° N, ${p.lon?.toFixed(3)}° E`;
  const [s, w, n, e] = p.bbox!;
  return `${s.toFixed(2)}–${n.toFixed(2)}° N, ${w.toFixed(2)}–${e.toFixed(2)}° E`;
}

export default function MapPage() {
  const { graph, byId } = useAtlas();
  const places = graph.places ?? [];
  const shown = places.filter((p) => p.status === "published");
  const held = places.filter((p) => p.status !== "published");
  const [selected, setSelected] = useState<string | null>(shown.find((p) => p.kind === "point")?.id ?? null);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<Record<string, L.Layer>>({});
  const current = places.find((p) => p.id === selected) ?? null;

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { scrollWheelZoom: false }).fitBounds(HIMACHAL);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 12,
      attribution: "© OpenStreetMap contributors",
    }).addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = null; layers.current = {}; };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    Object.values(layers.current).forEach((l) => l.remove());
    layers.current = {};
    for (const p of shown) {
      const on = p.id === selected;
      const layer = p.kind === "point"
        ? L.circleMarker([p.lat!, p.lon!], { radius: on ? 10 : 7, color: "#fbf7ef", weight: 2, fillColor: on ? "#a64d37" : "#364b3d", fillOpacity: 1 })
        : L.rectangle([[p.bbox![0], p.bbox![1]], [p.bbox![2], p.bbox![3]]], { color: on ? "#a64d37" : "#b77939", weight: on ? 2.5 : 1.5, dashArray: "6 4", fillOpacity: on ? 0.14 : 0.06 });
      layer.on("click", () => setSelected(p.id)).bindTooltip(p.name);
      layer.addTo(m);
      layers.current[p.id] = layer;
    }
  }, [shown.length, selected, graph]);

  return (
    <div className="container section">
      <p className="eyebrow">Map</p>
      <h1>Where the sources put things</h1>
      <p className="lede">
        Every point and box here is a coordinate printed in a public-domain gazetteer, with the page and the words it came from.
        Nothing is looked up from a modern map or estimated. Places whose printed coordinates could not be read with confidence are listed below the map, not drawn.
      </p>
      <div className="map-layout">
        <div className="map-frame" ref={el} role="application" aria-label="Map of places with sourced coordinates" />
        <aside className="card map-panel" aria-live="polite">
          {current ? (
            <>
              <h2>{current.name}</h2>
              <p className="map-coords">{current.kind === "box" ? "Stated extent: " : ""}{current.status === "published" ? fmt(current) : "Not placed on the map"}</p>
              <blockquote className="map-quote">“{current.quote}”</blockquote>
              <p className="muted small">{current.citation}</p>
              {current.url && <p className="small"><a href={current.url} target="_blank" rel="noreferrer">Open the scan on the Internet Archive</a></p>}
              <p><SaveButton kind="place" refId={current.id} /></p>
              {current.entity && byId[current.entity] && <p className="small">In the graph: <Link to={`/entity/${current.entity}`}>{byId[current.entity].name}</Link></p>}
              {current.status !== "published" && (
                <p className="map-held"><strong>Held.</strong> {current.gate_log.filter((g) => !g.ok).map((g) => g.detail).join("; ")}. {current.note}</p>
              )}
            </>
          ) : <p className="muted">Select a point or box on the map.</p>}
        </aside>
      </div>
      <h2 className="map-list-h">All places</h2>
      <ul className="map-list">
        {places.map((p) => (
          <li key={p.id}>
            <button type="button" className={`map-item ${p.id === selected ? "on" : ""}`} onClick={() => setSelected(p.id)}>
              <span>{p.name}</span>
              <span className={`chip ${p.status === "published" ? "" : "chip-held"}`}>
                {p.status === "published" ? (p.kind === "box" ? "Extent" : "Point") : "Held"}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="muted small">
        {shown.length} drawn, {held.length} held. Gazetteer coordinates are to the minute (about 1.8 km), so a point shows where the source places a town, not a surveyed spot.
      </p>
    </div>
  );
}
