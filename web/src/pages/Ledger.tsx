import React, { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAtlas } from "../data";
import { STATUS_META, displayStatus, idOf, predicateLabel } from "../meta";
import Receipt, { StatusChip, Confidence } from "../components/Receipt";
import type { DisplayStatus } from "../types";

export default function Ledger() {
  const { graph, byId } = useAtlas();
  const [tab, setTab] = useState<DisplayStatus | "all">("all");
  const [sort, setSort] = useState<"confidence" | "subject" | "source">("subject");
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    graph.links.forEach((l) => (c[displayStatus(l)] = (c[displayStatus(l)] ?? 0) + 1));
    return c;
  }, [graph]);
  const rows = graph.links
    .filter((l) => tab === "all" || displayStatus(l) === tab)
    .sort((a, b) => sort === "confidence" ? b.confidence - a.confidence
      : sort === "source" ? a.citation_ref.localeCompare(b.citation_ref)
      : (byId[idOf(a.source)]?.name ?? "").localeCompare(byId[idOf(b.source)]?.name ?? ""));

  return (
    <div className="container section">
      <p className="eyebrow">Evidence Ledger</p>
      <h1>The receipt behind every claim</h1>
      <p className="lede">Each row is one relationship in the atlas, with the source, page and words it rests on. Claims that failed verification are kept out of the public record.</p>
      <div className="ledger-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "all"} className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>All <span>{graph.links.length}</span></button>
        {(Object.keys(STATUS_META) as DisplayStatus[]).filter((s) => counts[s]).map((s) => (
          <button key={s} role="tab" aria-selected={tab === s} className={tab === s ? "on" : ""} onClick={() => setTab(s)}>{STATUS_META[s].label} <span>{counts[s]}</span></button>
        ))}
        <label className="ledger-sort">Sort <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
          <option value="subject">Subject</option><option value="confidence">Confidence</option><option value="source">Source</option>
        </select></label>
      </div>
      <div className="ledger-table-wrap">
        <table className="ledger-table">
          <thead><tr><th>Subject</th><th>Relationship</th><th>Object</th><th>Status</th><th>Confidence</th><th>Source, page</th><th>Excerpt</th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td><Link to={`/entity/${idOf(c.source)}`}>{byId[idOf(c.source)]?.name}</Link></td>
                <td>{predicateLabel(c.predicate)}</td>
                <td><Link to={`/entity/${idOf(c.target)}`}>{byId[idOf(c.target)]?.name}</Link></td>
                <td><StatusChip status={displayStatus(c)} /></td>
                <td><Confidence value={c.confidence} /></td>
                <td className="mono">{c.source_title} p. {c.page}</td>
                <td><Link to={`/claim/${c.id}`} className="excerpt">“{c.quote}”</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ledger-cards stack">{rows.map((c) => <Receipt key={c.id} claim={c} />)}</div>
    </div>
  );
}

export function ClaimPage() {
  const { id } = useParams();
  const { graph } = useAtlas();
  const c = graph.links.find((l) => String(l.id) === id);
  if (!c) return <div className="container section"><h2>No such claim</h2><p className="muted">It may have been rejected or not yet published. <Link to="/ledger">Back to the Ledger</Link></p></div>;
  const source = graph.sources.find((s) => s.id === c.source_id);
  const passage = source?.passages.find((p) => p.id === c.passage_id);
  const i = passage ? passage.text.toLowerCase().indexOf(c.quote.toLowerCase()) : -1;
  return (
    <div className="container section claim-page">
      <p className="eyebrow"><Link to="/ledger">Evidence Ledger</Link> / claim {c.id}</p>
      <Receipt claim={c} showGates />
      <div className="claim-cols">
        <section>
          <h2 className="h-sm">The passage</h2>
          {passage && (
            <blockquote className="source-quote">
              <p>{i >= 0 ? <>{passage.text.slice(0, i)}<mark>{passage.text.slice(i, i + c.quote.length)}</mark>{passage.text.slice(i + c.quote.length)}</> : passage.text}</p>
              <footer>{c.citation}</footer>
            </blockquote>
          )}
          <p className="small muted">Page image: not yet attached for this source. <a href={c.url} target="_blank" rel="noreferrer">Open the transcription</a></p>
        </section>
        <section>
          <h2 className="h-sm">Record</h2>
          <dl className="record">
            <dt>Extraction method</dt><dd>{c.extractor}</dd>
            <dt>Kind</dt><dd>{c.kind === "Fact" ? "Stated in the source" : "Inferred"}</dd>
            <dt>Reviewer</dt><dd>{c.reviewer ?? "Not yet reviewed"}</dd>
            {c.review_note && <><dt>Reviewer note</dt><dd>{c.review_note}</dd></>}
            <dt>Last change</dt><dd>{c.updated_at.slice(0, 10)}</dd>
            <dt>Other supporting sources</dt><dd className="muted">None recorded yet</dd>
            <dt>Contradicting evidence</dt><dd className="muted">None recorded yet</dd>
          </dl>
        </section>
      </div>
    </div>
  );
}
