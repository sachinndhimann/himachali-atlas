import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAtlas } from "../data";
import { EntityChip, Confidence } from "../components/Receipt";
import { idOf, predicateLabel } from "../meta";
import type { Claim } from "../types";

type Decision = "approve" | "reject";
interface Saved { decision: Decision; note: string; date: string }

const STORE = "atlas-review-decisions";
const NAME = "atlas-reviewer-name";

function read<T>(k: string, fallback: T): T {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function write(k: string, v: unknown) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: decisions stay in memory */ }
}

/** Held-for-review claims, with the passage beside each, and a way to record decisions that the engine can apply. */
export default function Review() {
  const { graph } = useAtlas();
  const queue = useMemo(() => graph.links.filter((c) => c.status === "review_needed"), [graph]);
  const [decisions, setDecisions] = useState<Record<string, Saved>>(() => read(STORE, {}));
  const [reviewer, setReviewer] = useState<string>(() => read(NAME, ""));
  useEffect(() => write(STORE, decisions), [decisions]);
  useEffect(() => write(NAME, reviewer), [reviewer]);

  const mine = queue.filter((c) => decisions[c.key]);
  const set = (c: Claim, decision: Decision, note: string) =>
    setDecisions((d) => ({ ...d, [c.key]: { decision, note, date: new Date().toISOString().slice(0, 10) } }));
  const clear = (c: Claim) => setDecisions((d) => { const n = { ...d }; delete n[c.key]; return n; });

  const download = () => {
    const out = {
      decisions: mine.map((c) => ({ key: c.key, ...decisions[c.key], reviewer: reviewer.trim() || "reviewer" })),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "decisions.json" });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="container section review-page">
      <p className="eyebrow">Editorial</p>
      <h1 className="h-lg">Review queue</h1>
      <p className="lede">
        These claims are not published as fact. A person reads the passage and decides. Approving an inference
        publishes it, but it stays marked as an inference.
      </p>

      <div className="review-bar card">
        <label>Your name
          <input value={reviewer} onChange={(e) => setReviewer(e.target.value)} placeholder="Recorded with each decision" />
        </label>
        <p className="mono small">{mine.length} of {queue.length} decided in this browser</p>
        <button className="btn btn-brand" disabled={!mine.length || !reviewer.trim()} onClick={download}>
          Download decisions
        </button>
      </div>
      <p className="small muted">
        Decisions stay in this browser until they are applied. Download the file, then run{" "}
        <code>histgraph review apply decisions.json</code> and commit <code>data/reviews.yaml</code>; the next
        build keeps them. Nothing here changes the live atlas by itself.
      </p>

      {queue.length === 0 && <p className="muted">Nothing is waiting for review. <Link to="/ledger">See the Evidence Ledger</Link>.</p>}

      <div className="stack">
        {queue.map((c) => <ReviewCard key={c.key} c={c} saved={decisions[c.key]} onSet={set} onClear={clear} />)}
      </div>
    </div>
  );
}

function ReviewCard({ c, saved, onSet, onClear }: {
  c: Claim; saved?: Saved; onSet: (c: Claim, d: Decision, note: string) => void; onClear: (c: Claim) => void;
}) {
  const { graph } = useAtlas();
  const [note, setNote] = useState(saved?.note ?? "");
  const passage = graph.sources.find((s) => s.id === c.source_id)?.passages.find((p) => p.id === c.passage_id);
  const i = passage ? passage.text.toLowerCase().indexOf(c.quote.toLowerCase()) : -1;
  const held = c.gate_log.filter((g) => !g.ok);
  return (
    <article className={`receipt receipt-review review-card ${saved ? `decided-${saved.decision}` : ""}`}>
      <header className="receipt-head">
        <span className="chip">{c.kind === "Fact" ? "Stated in source" : "Inference"}</span>
        <Confidence value={c.confidence} />
        {saved && <span className="chip">{saved.decision === "approve" ? "Approve" : "Reject"} (not yet applied)</span>}
        <span className="mono small muted">{c.key}</span>
      </header>
      <p className="receipt-claim">
        <EntityChip id={idOf(c.source)} /> <span className="predicate">{predicateLabel(c.predicate)}</span>{" "}
        <EntityChip id={idOf(c.target)} />
      </p>
      <ul className="receipt-gates">
        {held.map((g) => <li key={g.gate}><strong>{g.gate}:</strong> {g.detail}</li>)}
      </ul>
      {c.rationale && <p className="receipt-rationale">{c.rationale}</p>}
      {passage && (
        <blockquote className="source-quote">
          <p>{i >= 0
            ? <>{passage.text.slice(0, i)}<mark>{passage.text.slice(i, i + c.quote.length)}</mark>{passage.text.slice(i + c.quote.length)}</>
            : passage.text}</p>
          <footer>{c.citation}</footer>
        </blockquote>
      )}
      <div className="review-actions">
        <input value={note} onChange={(e) => setNote(e.target.value)} aria-label="Reviewer note"
               placeholder="Note: what you checked (optional)" />
        <button className="btn btn-brand" onClick={() => onSet(c, "approve", note)}>Approve</button>
        <button className="btn btn-quiet" onClick={() => onSet(c, "reject", note)}>Reject</button>
        {saved && <button className="btn btn-quiet" onClick={() => onClear(c)}>Undo</button>}
      </div>
    </article>
  );
}
