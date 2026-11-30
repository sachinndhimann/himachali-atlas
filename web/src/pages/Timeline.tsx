import React, { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAtlas } from "../data";
import { idOf, yearOf } from "../meta";
import Receipt from "../components/Receipt";
import TimelineStrip, { markKey, type Mark } from "../components/TimelineStrip";
import GraphCanvas from "../components/GraphCanvas";

export default function Timeline() {
  const { graph, byId } = useAtlas();
  const [params, setParams] = useSearchParams();
  const entity = params.get("entity");
  const dated = useMemo(() => graph.links.filter((l) => yearOf(l.date) && (!entity || idOf(l.source) === entity || idOf(l.target) === entity)), [graph, entity]);
  const [mark, setMark] = useState<Mark | null>(null);
  const at = params.get("at");
  const active = mark ?? (at ? null : null);
  const selectedClaims = active?.claims ?? (at ? dated.filter((c) => { const [lane, dates = ""] = at.split("|"); const [l, d] = markKey(c).split("|"); return l === lane && dates.split("+").includes(d); }) : []);
  const ids = new Set(selectedClaims.flatMap((c) => [idOf(c.source), idOf(c.target)]));
  const undated = graph.links.filter((l) => !yearOf(l.date)).length;

  return (
    <div className="container section">
      <p className="eyebrow">Timeline</p>
      <h1>{entity && byId[entity] ? `${byId[entity].name} through time` : "Himachal through time"}</h1>
      <p className="lede">
        Every marker is a dated claim from a source. Soft bars are approximate dates such as “6th century”.
        {entity && <> <Link to="/timeline" onClick={() => setParams({})}>Show everything</Link></>}
      </p>
      <TimelineStrip claims={dated} selected={active?.key ?? at} onSelect={(m) => { setMark(m); setParams((p) => { p.set("at", m.key); return p; }, { replace: true }); }} />
      <p className="muted small">{undated} sourced links carry no date in their source and are not placed here.</p>
      {selectedClaims.length > 0 ? (
        <div className="timeline-detail">
          <div className="stack">{selectedClaims.map((c) => <Receipt key={c.id} claim={c} />)}</div>
          <div className="graph-frame small">
            <GraphCanvas nodes={graph.nodes.filter((n) => ids.has(n.id))} links={selectedClaims} showLabels="all" interactive={false} />
          </div>
        </div>
      ) : <p className="muted">Select a marker to see its receipts and the entities involved.</p>}
    </div>
  );
}
