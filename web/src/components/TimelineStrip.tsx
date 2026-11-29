import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAtlas } from "../data";
import { STATUS_META, displayStatus, idOf, predicateLabel, yearOf } from "../meta";
import type { Claim } from "../types";

interface Mark { key: string; year: number; approx: boolean; lane: string; claims: Claim[] }

/** Horizontal timeline of dated claims, one lane per source region. */
export default function TimelineStrip({ claims, compact = false, selected, onSelect }: {
  claims: Claim[]; compact?: boolean; selected?: string | null; onSelect?: (m: Mark) => void;
}) {
  const { byId } = useAtlas();
  const nav = useNavigate();
  const [hover, setHover] = useState<string | null>(null);

  const { marks, lanes, lo, hi } = useMemo(() => {
    const groups = new Map<string, Mark>();
    claims.forEach((c) => {
      const y = yearOf(c.date);
      if (!y) return;
      const lane = c.source_title;
      const key = `${lane}|${c.date}`;
      const g = groups.get(key) ?? { key, year: y.year, approx: y.approx, lane, claims: [] };
      g.claims.push(c);
      groups.set(key, g);
    });
    const marks = [...groups.values()].sort((a, b) => a.year - b.year);
    const lanes = [...new Set(marks.map((m) => m.lane))].sort();
    const years = marks.map((m) => m.year);
    const lo = Math.floor((Math.min(...years) - 60) / 100) * 100;
    const hi = Math.ceil((Math.max(...years) + 60) / 100) * 100;
    return { marks, lanes, lo, hi };
  }, [claims]);

  if (marks.length === 0) return <p className="muted">No dated claims yet.</p>;

  const W = 1000, left = compact ? 90 : 120, right = 24, laneH = compact ? 56 : 72, top = 36;
  const H = top + lanes.length * laneH + 16;
  const X = (y: number) => left + ((y - lo) / (hi - lo)) * (W - left - right);
  const ticks: number[] = [];
  for (let t = lo; t <= hi; t += 100) ticks.push(t);

  const label = (m: Mark) => {
    const c = m.claims[0];
    const ev = [idOf(c.source), idOf(c.target)].map((id) => byId[id]).find((e) => e?.type === "Event");
    return ev ? ev.name.replace(/\s*\(.*\)$/, "") : `${byId[idOf(c.source)]?.name} ${predicateLabel(c.predicate)}`;
  };

  return (
    <div className="timeline-strip">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Timeline of dated, sourced events">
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
        {marks.map((m) => {
          const y = top + lanes.indexOf(m.lane) * laneH + laneH / 2;
          const x = X(m.year);
          const st = displayStatus(m.claims[0]);
          const active = hover === m.key || selected === m.key;
          const laneIdx = marks.filter((o) => o.lane === m.lane).indexOf(m);
          const above = laneIdx % 2 === 0;
          return (
            <g key={m.key} className="tl-mark" tabIndex={0} role="button"
               aria-label={`${m.approx ? "About " : ""}${m.claims[0].date}: ${label(m)}`}
               onMouseEnter={() => setHover(m.key)} onMouseLeave={() => setHover(null)}
               onClick={() => (onSelect ? onSelect(m) : nav(`/timeline?at=${encodeURIComponent(m.key)}`))}
               onKeyDown={(e) => e.key === "Enter" && (onSelect ? onSelect(m) : nav(`/timeline?at=${encodeURIComponent(m.key)}`))}>
              {m.approx
                ? <rect x={x - 38} y={y - 6} width={76} height={12} rx={6} fill="var(--source)" fillOpacity={active ? 0.5 : 0.25} />
                : <path d={`M${x} ${y - 8}l8 8-8 8-8-8z`} fill={st === "review" ? "var(--paper)" : "var(--event)"} stroke="var(--event)" strokeWidth="1.5" strokeDasharray={STATUS_META[st].dash ? "3 2" : undefined} />}
              <text x={x} y={above ? y - 14 : y + 24} textAnchor="middle" className={`tl-label ${active ? "on" : ""}`}>
                {m.approx ? `c. ${m.claims[0].date}` : m.claims[0].date?.slice(0, 4)}
              </text>
              {(active || !compact) && (
                <text x={x} y={above ? y - 28 : y + 38} textAnchor="middle" className="tl-name">{label(m)}</text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export type { Mark };
