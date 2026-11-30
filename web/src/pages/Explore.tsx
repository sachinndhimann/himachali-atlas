import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAtlas } from "../data";
import { STATUS_META, TYPE_META, displayStatus, idOf } from "../meta";
import GraphCanvas from "../components/GraphCanvas";
import Receipt, { StatusChip } from "../components/Receipt";
import SearchBox from "../components/SearchBox";
import McpCard from "../components/McpCard";
import LookSwitch from "../components/LookSwitch";
import { useGraphTheme } from "../graphTheme";
import type { Claim, DisplayStatus, EntityType } from "../types";

const ALL_STATUSES: DisplayStatus[] = ["verified", "linked", "inferred", "review"];

export default function Explore() {
  const theme = useGraphTheme();
  const { graph, byId, claimsOf } = useAtlas();
  const [params, setParams] = useSearchParams();
  const presentTypes = useMemo(() => [...new Set(graph.nodes.map((n) => n.type))] as EntityType[], [graph]);
  const initialTypes = params.get("types")?.split(",").filter((t) => presentTypes.includes(t as EntityType)) as EntityType[] | undefined;

  const [types, setTypes] = useState<Set<EntityType>>(new Set(presentTypes));
  const [highlightTypes] = useState<Set<EntityType> | null>(initialTypes?.length ? new Set(initialTypes) : null);
  const [statuses, setStatuses] = useState<Set<DisplayStatus>>(new Set(ALL_STATUSES));
  const [mode, setMode] = useState<"2d" | "3d">("2d");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(
    params.get("focus") ?? (initialTypes?.length ? graph.nodes.find((n) => initialTypes.includes(n.type))?.id ?? null : null));
  const [selectedClaim, setSelectedClaim] = useState<Claim | null>(null);

  useEffect(() => {
    const next = new URLSearchParams(params);
    if (selectedId) next.set("focus", selectedId); else next.delete("focus");
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const nodes = useMemo(() => graph.nodes.filter((n) => types.has(n.type)), [graph, types]);
  const nodeIds = useMemo(() => new Set(nodes.map((n) => n.id)), [nodes]);
  const links = useMemo(
    () => graph.links.filter((l) => statuses.has(displayStatus(l)) && nodeIds.has(idOf(l.source)) && nodeIds.has(idOf(l.target))),
    [graph, statuses, nodeIds]
  );

  const toggle = <T,>(set: Set<T>, v: T, fn: (s: Set<T>) => void) => {
    const n = new Set(set);
    n.has(v) ? n.delete(v) : n.add(v);
    fn(n);
  };

  const selected = selectedId ? byId[selectedId] : null;
  const rels = selected ? links.filter((l) => idOf(l.source) === selected.id || idOf(l.target) === selected.id) : [];
  const grouped = rels.reduce<Record<string, Claim[]>>((acc, c) => ((acc[c.predicate] ??= []).push(c), acc), {});
  const hiddenCount = selected ? claimsOf(selected.id).length - rels.length : 0;

  const pickNode = (id: string | null) => { setSelectedClaim(null); setSelectedId(id); };

  return (
    <div className="explore">
      <div className="explore-canvas">
        <GraphCanvas nodes={nodes} links={links} selectedId={selectedId} mode={mode}
                     onSelectNode={pickNode} onSelectLink={(c) => { setSelectedClaim(c); setSelectedId(null); }} />
      </div>

      <div className="explore-toolbar">
        <div className="explore-search"><SearchBox compact onPick={(id) => pickNode(id)} /></div>
        <button className="tool-btn" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen}>Filters</button>
        <div className="seg" role="group" aria-label="View">
          <button className={mode === "2d" ? "on" : ""} onClick={() => setMode("2d")}>2D</button>
          <button className={mode === "3d" ? "on" : ""} onClick={() => setMode("3d")} title="3D view">3D</button>
        </div>
        <LookSwitch />
        <button className="tool-btn" onClick={() => { pickNode(null); setTypes(new Set(presentTypes)); setStatuses(new Set(ALL_STATUSES)); }}>Reset</button>
      </div>

      {filtersOpen && (
        <aside className="filter-drawer" aria-label="Filters">
          <h3>Entity type</h3>
          {presentTypes.map((t) => (
            <label key={t} className={highlightTypes?.has(t) ? "hl" : ""}>
              <input type="checkbox" checked={types.has(t)} onChange={() => toggle(types, t, setTypes)} />
              <span className="dot" style={{ background: theme.type[t] }} /> {TYPE_META[t].label}
            </label>
          ))}
          <h3>Verification</h3>
          {ALL_STATUSES.map((s) => (
            <label key={s}>
              <input type="checkbox" checked={statuses.has(s)} onChange={() => toggle(statuses, s, setStatuses)} />
              <StatusChip status={s} />
            </label>
          ))}
          <p className="muted small">Period and region filters arrive with more sources.</p>
        </aside>
      )}

      <div className="graph-legend" aria-hidden="true">
        {presentTypes.map((t) => <span key={t}><i className="dot" style={{ background: theme.type[t] }} />{TYPE_META[t].label}</span>)}
        <span className="legend-sep" />
        {ALL_STATUSES.map((s) => (
          <span key={s}><svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke={theme.status[s]} strokeWidth="2" strokeDasharray={STATUS_META[s].dash?.join(" ")} /></svg>{STATUS_META[s].label}</span>
        ))}
      </div>

      {!selected && !selectedClaim && (
        <>
          <div className="explore-mcp"><McpCard /></div>
          <div className="explore-caption" aria-hidden="true">
            <p>{links.length} sourced links.</p>
            <p><em>Every one cites a page.</em></p>
          </div>
        </>
      )}

      {(selected || selectedClaim) && (
        <aside className="entity-panel" aria-label="Details">
          <button className="panel-close" onClick={() => pickNode(null)} aria-label="Close panel">×</button>
          {selected && (
            <>
              <p className="eyebrow">{TYPE_META[selected.type].label}</p>
              <h2 className="panel-title">{selected.name}</h2>
              {selected.aliases.length > 0 && <p className="muted small">Also written {selected.aliases.join(", ")}</p>}
              <p className="small attested">Attested in {selected.evidence_citation}</p>
              <div className="panel-actions">
                <Link className="btn btn-quiet" to={`/entity/${selected.id}`}>Open profile</Link>
                <Link className="btn btn-quiet" to={`/timeline?entity=${selected.id}`}>On the timeline</Link>
              </div>
              <h3 className="panel-h">Relationships <span className="muted">({rels.length})</span></h3>
              {rels.length === 0 && <p className="muted">No relationships with the current filters.</p>}
              {Object.entries(grouped).map(([p, cs]) => (
                <div key={p} className="stack">{cs.map((c) => <Receipt key={c.id} claim={c} onSelect={pickNode} />)}</div>
              ))}
              {hiddenCount > 0 && <p className="muted small">{hiddenCount} more hidden by filters.</p>}
            </>
          )}
          {selectedClaim && (
            <>
              <p className="eyebrow">Relationship receipt</p>
              <Receipt claim={selectedClaim} onSelect={pickNode} showGates />
            </>
          )}
        </aside>
      )}
    </div>
  );
}
