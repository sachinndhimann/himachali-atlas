import React, { useEffect } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAtlas } from "../data";
import { displayStatus } from "../meta";
import Receipt from "../components/Receipt";
import type { Claim, Passage } from "../types";

export default function Archive() {
  const { graph } = useAtlas();
  return (
    <div className="container section">
      <p className="eyebrow">Source archive</p>
      <h1>The reading room</h1>
      <p className="lede">Every claim in the atlas points into one of these texts. Primary sources (gazetteers, state records, copper-plate translations) join as they are digitised.</p>
      <div className="source-grid">
        {graph.sources.map((s) => {
          const n = graph.links.filter((l) => l.source_id === s.id).length;
          return (
            <Link key={s.id} to={`/archive/${s.id}`} className="source-card card">
              <span className="chip">{s.kind === "primary" ? "Primary source" : "Secondary source"}</span>
              <h3>{s.title}</h3>
              <p className="muted">{s.work}{s.volume ? `, vol. ${s.volume}` : ""} · {s.year}</p>
              <p className="small">{s.passages.length} passages · {n} claims extracted</p>
              <p className="small muted">{s.license}</p>
            </Link>
          );
        })}
        <div className="source-card card pending">
          <span className="chip">Next</span>
          <h3>Kangra District Gazetteer (1904/1906)</h3>
          <p className="muted small">The text both Britannica entries cite. Queued for OCR and extraction.</p>
        </div>
      </div>
    </div>
  );
}

function highlight(p: Passage, claims: Claim[]) {
  const spans = claims
    .map((c) => ({ c, i: p.text.toLowerCase().indexOf(c.quote.toLowerCase()) }))
    .filter((x) => x.i >= 0)
    .sort((a, b) => a.i - b.i);
  const out: React.ReactNode[] = [];
  let pos = 0;
  spans.forEach(({ c, i }) => {
    if (i < pos) return; // overlapping quote already marked
    out.push(p.text.slice(pos, i));
    out.push(<mark key={c.id} className={`hl-${displayStatus(c)}`} title={`Claim ${c.id}`}><Link to={`/claim/${c.id}`}>{p.text.slice(i, i + c.quote.length)}</Link></mark>);
    pos = i + c.quote.length;
  });
  out.push(p.text.slice(pos));
  return out;
}

export function SourceReader() {
  const { id } = useParams();
  const { hash } = useLocation();
  const { graph } = useAtlas();
  const s = graph.sources.find((x) => x.id === id);
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "center" });
  }, [hash, s]);
  if (!s) return <div className="container section"><h2>Source not found</h2><Link to="/archive">Back to the archive</Link></div>;
  const claims = graph.links.filter((l) => l.source_id === s.id);
  return (
    <div className="container section reader">
      <p className="eyebrow"><Link to="/archive">Archive</Link> / {s.title}</p>
      <h1>{s.title}</h1>
      <p className="muted">{s.work}{s.volume ? `, vol. ${s.volume}` : ""} ({s.year}) · {s.license}</p>
      <p className="small">{s.notes} <a href={s.url} target="_blank" rel="noreferrer">Open the transcription</a></p>
      <div className="reader-cols">
        <div className="reader-text">
          {s.passages.map((p) => (
            <section key={p.id} id={p.id} className={`passage ${hash === `#${p.id}` ? "target" : ""}`}>
              <div className="passage-meta mono">p. {p.page} · {s.id}#{p.id}</div>
              <p>{highlight(p, claims.filter((c) => c.passage_id === p.id))}</p>
            </section>
          ))}
        </div>
        <aside>
          <h2 className="h-sm">Claims extracted <span className="muted">({claims.length})</span></h2>
          <div className="stack">{claims.map((c) => <Receipt key={c.id} claim={c} />)}</div>
        </aside>
      </div>
    </div>
  );
}

