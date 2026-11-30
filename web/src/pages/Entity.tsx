import React, { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { useAtlas } from "../data";
import { TYPE_META, displayStatus, idOf, yearOf } from "../meta";
import GraphCanvas from "../components/GraphCanvas";
import Receipt from "../components/Receipt";
import TimelineStrip from "../components/TimelineStrip";
import SaveButton from "../components/SaveButton";

export default function EntityPage() {
  const { id = "" } = useParams();
  const { graph, byId, claimsOf } = useAtlas();
  const e = byId[id];
  const claims = useMemo(() => (e ? claimsOf(e.id) : []), [e, claimsOf]);
  if (!e) return <div className="container section"><h2>Not in the atlas</h2><p className="muted">No entity called “{id}”. <Link to="/explore">Back to the graph</Link></p></div>;

  const neighbourIds = new Set([e.id, ...claims.flatMap((c) => [idOf(c.source), idOf(c.target)])]);
  const nodes = graph.nodes.filter((n) => neighbourIds.has(n.id));
  const years = claims.map((c) => yearOf(c.date)).filter(Boolean) as { year: number }[];
  const period = years.length ? `${Math.min(...years.map((y) => y.year))}–${Math.max(...years.map((y) => y.year))}` : null;
  const facts = claims.filter((c) => displayStatus(c) === "linked" || displayStatus(c) === "verified");
  const other = claims.filter((c) => !facts.includes(c));
  const [srcId, pid] = e.evidence.split("#");
  const source = graph.sources.find((s) => s.id === srcId);
  const passage = source?.passages.find((p) => p.id === pid);
  const regions = [...new Set(claims.map((c) => c.source_title))];

  return (
    <article className="entity-page">
      <header className="entity-header">
        <div className="container">
          <p className="eyebrow">{TYPE_META[e.type].label}</p>
          <h1>{e.name}</h1>
          <div className="badges">
            {period && <span className="chip">Dated links {period}</span>}
            {regions.map((r) => <span key={r} className="chip">In the {r} entry</span>)}
            <span className="chip">{claims.length} sourced links</span>
          </div>
          {e.aliases.length > 0 && <p className="muted">Also written {e.aliases.join(", ")}</p>}
          <Link className="btn btn-brand" to={`/explore?focus=${e.id}`}>Explore in graph</Link> <SaveButton kind="entity" refId={e.id} />
        </div>
      </header>
      <div className="container entity-body">
        <div className="entity-main">
          <section>
            <h2 className="h-sm">Attested in</h2>
            {passage && source && (
              <blockquote className="source-quote">
                <p>{passage.text}</p>
                <footer>{source.work}{source.volume ? `, vol. ${source.volume}` : ""} ({source.year}), “{source.title}”, <span className="mono">p. {passage.page} · {e.evidence}</span></footer>
              </blockquote>
            )}
            <p className="muted small">The atlas does not write summaries it cannot source. A description will appear once a reviewer drafts one from these passages.</p>
          </section>
          {years.length > 0 && (
            <section>
              <h2 className="h-sm">Timeline</h2>
              <TimelineStrip claims={claims} compact />
            </section>
          )}
          <section>
            <h2 className="h-sm">Stated in the sources <span className="muted">({facts.length})</span></h2>
            <div className="stack">{facts.map((c) => <Receipt key={c.id} claim={c} />)}</div>
          </section>
          {other.length > 0 && (
            <section>
              <h2 className="h-sm">Inferred or under review <span className="muted">({other.length})</span></h2>
              <div className="stack">{other.map((c) => <Receipt key={c.id} claim={c} />)}</div>
            </section>
          )}
        </div>
        <aside className="entity-aside">
          <div className="graph-frame small"><GraphCanvas nodes={nodes} links={claims} selectedId={e.id} showLabels="all" interactive={false} /></div>
          <p className="muted small">One step out from {e.name}.</p>
        </aside>
      </div>
    </article>
  );
}
