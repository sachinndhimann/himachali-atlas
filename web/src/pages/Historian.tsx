import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useAtlas } from "../data";
import { displayStatus, idOf, predicateLabel } from "../meta";
import Receipt, { EntityChip } from "../components/Receipt";
import TimelineStrip from "../components/TimelineStrip";
import type { Claim, Entity } from "../types";

const EXAMPLES = [
  "What was Chamba's relationship with the Mughal empire?",
  "How is Mahmud of Ghazni connected to Kangra?",
  "When did British influence reach Mandi?",
  "Which relationships about Bhuri Singh are inferred rather than documented?",
];

function mentioned(q: string, nodes: Entity[]): Entity[] {
  const s = ` ${q.toLowerCase().replace(/[^a-z0-9 ]+/g, " ")} `;
  const hits = nodes.filter((n) => [n.name, ...n.aliases].some((label) => {
    const l = label.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").trim();
    return l.length > 3 && s.includes(` ${l} `);
  }));
  // prefer the most specific match when one name contains another (e.g. "Kangra Fort" vs "Kangra")
  return hits.filter((h) => !hits.some((o) => o !== h && o.name.toLowerCase().includes(h.name.toLowerCase()) && s.includes(` ${o.name.toLowerCase()} `)));
}

function path(links: Claim[], a: string, b: string): Claim[] | null {
  const prev = new Map<string, [string, Claim] | null>([[a, null]]);
  const q = [a];
  while (q.length) {
    const n = q.shift()!;
    if (n === b) {
      const out: Claim[] = [];
      let cur = n;
      while (prev.get(cur)) { const [p, c] = prev.get(cur)!; out.unshift(c); cur = p; }
      return out;
    }
    links.forEach((l) => {
      const s = idOf(l.source), t = idOf(l.target);
      const next = s === n ? t : t === n ? s : null;
      if (next && !prev.has(next)) { prev.set(next, [n, l]); q.push(next); }
    });
  }
  return null;
}

interface Answer { q: string; entities: Entity[]; evidence: Claim[]; uncertain: Claim[]; summary: string }

export default function Historian() {
  const { graph, byId } = useAtlas();
  const [q, setQ] = useState("");
  const [answers, setAnswers] = useState<Answer[]>([]);

  const ask = (question: string) => {
    const ents = mentioned(question, graph.nodes);
    const stated = graph.links.filter((l) => l.status === "published" && l.kind === "Fact");
    let evidence: Claim[] = [];
    if (ents.length >= 2) evidence = path(stated, ents[0].id, ents[1].id) ?? [];
    if (evidence.length === 0) evidence = stated.filter((l) => ents.some((e) => idOf(l.source) === e.id || idOf(l.target) === e.id));
    const uncertain = graph.links.filter((l) => displayStatus(l) === "inferred" || displayStatus(l) === "review")
      .filter((l) => ents.some((e) => idOf(l.source) === e.id || idOf(l.target) === e.id));
    const summary = evidence.length
      ? evidence.map((c) => `${byId[idOf(c.source)]?.name} ${predicateLabel(c.predicate)} ${byId[idOf(c.target)]?.name}${c.date ? ` (${c.date})` : ""} [${c.source_title}, p. ${c.page}]`).join("; ") + "."
      : ents.length
        ? `The atlas has no stated relationship that answers this for ${ents.map((e) => e.name).join(" and ")}.`
        : "The atlas does not hold anything on that yet. Try naming a ruler, state, place or event.";
    setAnswers((a) => [{ q: question, entities: ents, evidence, uncertain, summary }, ...a]);
    setQ("");
  };

  return (
    <div className="container section historian">
      <p className="eyebrow">The Historian</p>
      <h1>Ask the archive</h1>
      <p className="lede">
        Answers are assembled only from sourced links in the atlas, with the receipts attached. This preview matches
        names in your question; the AI Historian will use the same graph through its MCP server and the same rule:
        no source, no claim.
      </p>
      <form className="ask" onSubmit={(e) => { e.preventDefault(); if (q.trim()) ask(q); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about a ruler, kingdom, place or event…" aria-label="Your question" />
        <button className="btn btn-brand" type="submit">Ask</button>
      </form>
      <div className="examples">
        {EXAMPLES.map((ex) => <button key={ex} className="chip" onClick={() => ask(ex)}>{ex}</button>)}
      </div>
      {answers.map((a, i) => (
        <article key={i} className="answer card">
          <h2 className="answer-q">{a.q}</h2>
          <section><h3 className="h-xs">Answer</h3><p>{a.summary}</p></section>
          {a.entities.length > 0 && (
            <section><h3 className="h-xs">Connected entities</h3><div className="chips">{a.entities.map((e) => <EntityChip key={e.id} id={e.id} />)}</div></section>
          )}
          {a.evidence.some((c) => c.date) && (
            <section><h3 className="h-xs">Timeline</h3><TimelineStrip claims={a.evidence} compact /></section>
          )}
          {a.evidence.length > 0 && (
            <section><h3 className="h-xs">Evidence</h3><div className="stack">{a.evidence.map((c) => <Receipt key={c.id} claim={c} />)}</div></section>
          )}
          <section className="uncertainty">
            <h3 className="h-xs">Uncertainty</h3>
            {a.uncertain.length === 0
              ? <p>No inferred or unreviewed links touch these entities. Coverage is limited to the sources in the archive.</p>
              : <><p>These links are inferences or still under review, so they are not part of the answer above:</p>
                  <div className="stack">{a.uncertain.map((c) => <Receipt key={c.id} claim={c} />)}</div></>}
          </section>
          {a.entities[0] && (
            <section className="explore-row">
              <Link to={`/explore?focus=${a.entities[0].id}`}>Open in the graph</Link>
              <Link to={`/timeline?entity=${a.entities[0].id}`}>On the timeline</Link>
              <Link to={`/entity/${a.entities[0].id}`}>Profile</Link>
            </section>
          )}
        </article>
      ))}
    </div>
  );
}
