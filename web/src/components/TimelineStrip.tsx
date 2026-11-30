import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAtlas } from "../data";
import { STATUS_META, displayStatus, idOf, predicateLabel, yearOf } from "../meta";
import type { Claim } from "../types";

export interface Mark { key: string; year: number; approx: boolean; lane: string; claims: Claim[]; count: number }

/** One lane per region, so the same event reported by two sources of that region sits on one marker. */
export function laneOf(c: Claim): string {
  const id = c.source_id;
  if (id.includes("kangra")) return "Kangra";
  if (id.includes("mandi")) return "Mandi";
  if (id.includes("chamba")) return "Chamba";
  if (id.includes("simla")) return "Simla";
  return c.source_title;
}
export const markKey = (c: Claim) => `${laneOf(c)}|${c.date}`;

const W = 1000;
const MERGE_PX = 20; // markers closer than this (in a 1000-wide view) collapse into one numbered badge

const PRESETS: { label: string; lo: number; hi: number }[] = [
  { label: "1500–1950", lo: 1500, hi: 1950 },
  { label: "1750–1950", lo: 1750, hi: 1950 },
];

/** Horizontal timeline of dated claims. Markers carry no text of their own: hover, focus or tap shows what they are. */
export default function TimelineStrip({ claims, compact = false, selected, onSelect }: {
  claims: Claim[]; compact?: boolean; selected?: string | null; onSelect?: (m: Mark) => void;
}) {
  const { byId } = useAtlas();
  const nav = useNavigate();
  const [hover, setHover] = useState<string | null>(null);
  const [range, setRange] = useState<{ lo: number; hi: number } | null>(null);

  const singles = useMemo(() => {
    const groups = new Map<string, Mark>();
    claims.forEach((c) => {
      const y = yearOf(c.date);
      if (!y) return;
      const key = markKey(c);
      const g = groups.get(key) ?? { key, year: y.year, approx: y.approx, lane: laneOf(c), claims: [], count: 0 };
      g.claims.push(c); g.count = g.claims.length;
      groups.set(key, g);
    });
    return [...groups.values()].sort((a, b) => a.year - b.year);
  }, [claims]);

  const span = useMemo(() => {
    const years = singles.map((m) => m.year);
    return { lo: Math.floor((Math.min(...years) - 60) / 100) * 100, hi: Math.ceil((Math.max(...years) + 60) / 100) * 100 };
  }, [singles]);

  if (singles.length === 0) return <p className="muted">No dated claims yet.</p>;

  const lo = range?.lo ?? span.lo, hi = range?.hi ?? span.hi;
  const visible = singles.filter((m) => m.year >= lo && m.year <= hi);
  const lanes = [...new Set(singles.map((m) => m.lane))].sort();
  const left = compact ? 90 : 120, right = 24, laneH = compact ? 52 : 64, top = 36;
  const H = top + lanes.length * laneH + 16;
  const X = (y: number) => left + ((y - lo) / (hi - lo)) * (W - left - right);
  const step = hi - lo <= 250 ? 25 : hi - lo <= 600 ? 50 : 100;
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);

  // collapse crowded markers in each lane into numbered clusters
  const drawn: Mark[] = [];
  lanes.forEach((lane) => {
    let cur: Mark | null = null, lastX = -1e9;
    visible.filter((m) => m.lane === lane).forEach((m) => {
      const x = X(m.year);
      if (cur && x - lastX < MERGE_PX) {
        cur.claims.push(...m.claims); cur.count += m.count; cur.key += `+${m.key.split("|")[1]}`; cur.approx = cur.approx && m.approx;
      } else {
        cur = { ...m, claims: [...m.claims] }; drawn.push(cur);
      }
      lastX = x;
    });
  });

  const name = (c: Claim) => {
    const ev = [idOf(c.source), idOf(c.target)].map((id) => byId[id]).find((e) => e?.type === "Event");
    return ev ? ev.name : `${byId[idOf(c.source)]?.name} ${predicateLabel(c.predicate)} ${byId[idOf(c.target)]?.name}`;
  };
  const describe = (m: Mark) => {
    const titles = [...new Set(m.claims.map(name))];
    const years = [...new Set(m.claims.map((c) => c.date))].sort();
    const sources = [...new Set(m.claims.map((c) => c.source_title))];
    return { titles, years, sources };
  };
  const pick = (m: Mark) => (onSelect ? onSelect(m) : nav(`/timeline?at=${encodeURIComponent(m.key)}`));
  const shown = drawn.find((m) => m.key === hover);

  return (
    <div className="timeline-wrap">
      {!compact && (
        <div className="tl-zoom" role="group" aria-label="Zoom the timeline">
          <span className="muted small">Zoom</span>
          <button type="button" className={`tl-chip ${!range ? "on" : ""}`} onClick={() => setRange(null)}>Whole span</button>
          {PRESETS.map((p) => (
            <button key={p.label} type="button" className={`tl-chip ${range?.lo === p.lo ? "on" : ""}`}
              disabled={!singles.some((m) => m.year >= p.lo && m.year <= p.hi)} onClick={() => setRange({ lo: p.lo, hi: p.hi })}>{p.label}</button>
          ))}
          <span className="muted small tl-hint">Hover, focus or tap a marker to see what it is.</span>
        </div>
      )}
      <div className="timeline-strip">
        <div className="tl-canvas" onMouseLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Timeline of dated, sourced events">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={X(t)} x2={X(t)} y1={top - 8} y2={H - 8} stroke="var(--rule)" />
                <text x={X(t)} y={top - 14} textAnchor="middle" className="tl-tick">{t === 0 ? "1 CE" : t}</text>
              </g>
            ))}
            {lanes.map((lane, i) => (
              <g key={lane}>
                <line x1={left} x2={W - right} y1={top + i * laneH + laneH / 2} y2={top + i * laneH + laneH / 2} stroke="var(--brand)" strokeOpacity="0.25" />
                <text x={0} y={top + i * laneH + laneH / 2 + 4} className="tl-lane">{lane}</text>
              </g>
            ))}
            {drawn.map((m, idx) => {
              const y = top + lanes.indexOf(m.lane) * laneH + laneH / 2;
              const x = X(m.year);
              const cluster = m.count > 1 && m.claims.some((c) => c.date !== m.claims[0].date);
              const st = displayStatus(m.claims[0]);
              const active = hover === m.key || selected === m.key;
              const d = describe(m);
              const when = cluster ? `${d.years[0]?.slice(0, 4)}–${d.years[d.years.length - 1]?.slice(0, 4)}` : m.claims[0].date;
              const above = idx % 2 === 0;
              return (
                <g key={m.key} className="tl-mark" tabIndex={0} role="button"
                   aria-label={`${cluster ? `${d.titles.length} events, ` : ""}${m.approx ? "about " : ""}${when}: ${d.titles.slice(0, 3).join("; ")}${d.titles.length > 3 ? "…" : ""}`}
                   onMouseEnter={() => setHover(m.key)} onFocus={() => setHover(m.key)} onBlur={() => setHover(null)}
                   onClick={() => pick(m)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pick(m))}>
                  <circle cx={x} cy={y} r={16} fill="transparent" />
                  {cluster
                    ? <><circle cx={x} cy={y} r={11} fill="var(--event)" fillOpacity={active ? 1 : 0.88} /><text x={x} y={y + 4} textAnchor="middle" className="tl-count">{d.titles.length}</text></>
                    : m.approx
                      ? <rect x={x - 38} y={y - 6} width={76} height={12} rx={6} fill="var(--source)" fillOpacity={active ? 0.5 : 0.25} />
                      : <path d={`M${x} ${y - 8}l8 8-8 8-8-8z`} fill={st === "review" ? "var(--paper)" : "var(--event)"} stroke="var(--event)" strokeWidth={active ? 2.5 : 1.5} strokeDasharray={STATUS_META[st].dash ? "3 2" : undefined} />}
                  {!cluster && !compact && (
                    <text x={x} y={above ? y - 14 : y + 26} textAnchor="middle" className={`tl-label ${active ? "on" : ""}`}>
                      {m.approx ? `c. ${m.claims[0].date}` : m.claims[0].date?.slice(0, 4)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {shown && (() => {
            const d = describe(shown);
            const y = top + lanes.indexOf(shown.lane) * laneH + laneH / 2;
            const xp = (X(shown.year) / W) * 100;
            const flip = xp > 62;
            const below = lanes.indexOf(shown.lane) < lanes.length - 1 || lanes.length === 1;
            return (
              <div className={`tl-tip ${flip ? "flip" : ""} ${below ? "below" : ""}`} role="tooltip"
                   style={{ left: `${xp}%`, top: `${(y / H) * 100}%` }}>
                <p className="tl-tip-when">{d.years.length > 1 ? `${d.years[0]?.slice(0, 4)}–${d.years[d.years.length - 1]?.slice(0, 4)}` : shown.approx ? `c. ${d.years[0]}` : d.years[0]}
                  {d.titles.length > 1 && <span> · {d.titles.length} events</span>}</p>
                <ul>{d.titles.slice(0, 5).map((t) => <li key={t}>{t}</li>)}</ul>
                {d.titles.length > 5 && <p className="tl-tip-more">+ {d.titles.length - 5} more. Select to list them all.</p>}
                <p className="tl-tip-src">{d.sources.join(" · ")}</p>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
