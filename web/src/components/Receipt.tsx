import React from "react";
import { Link } from "react-router-dom";
import { useAtlas } from "../data";
import { STATUS_META, TYPE_META, displayStatus, idOf, predicateLabel } from "../meta";
import type { Claim, DisplayStatus } from "../types";

export function StatusChip({ status }: { status: DisplayStatus }) {
  return (
    <span className={`chip status status-${status}`} title={STATUS_META[status].help}>
      <svg width="16" height="4" aria-hidden="true">
        <line x1="0" y1="2" x2="16" y2="2" stroke="currentColor" strokeWidth="2" strokeDasharray={STATUS_META[status].dash?.join(" ") ?? undefined} />
      </svg>
      {STATUS_META[status].label}
    </span>
  );
}

export function EntityChip({ id, onSelect }: { id: string; onSelect?: (id: string) => void }) {
  const { byId } = useAtlas();
  const e = byId[id];
  if (!e) return <span className="chip">{id}</span>;
  const inner = (
    <>
      <span className="dot" style={{ background: TYPE_META[e.type].color }} />
      {e.name}
    </>
  );
  return onSelect ? (
    <button className="entity-chip" onClick={() => onSelect(id)}>{inner}</button>
  ) : (
    <Link className="entity-chip" to={`/entity/${id}`}>{inner}</Link>
  );
}

export function Confidence({ value }: { value: number }) {
  const filled = Math.round(value * 5);
  return (
    <span className="confidence" title={`Extraction confidence ${value.toFixed(2)}`}>
      {[0, 1, 2, 3, 4].map((i) => <i key={i} className={i < filled ? "on" : ""} />)}
      <span className="mono">{value.toFixed(2)}</span>
    </span>
  );
}

/** The receipt behind one claim. Same layout everywhere a claim appears. */
export default function Receipt({ claim, onSelect, showGates = false }: {
  claim: Claim; onSelect?: (id: string) => void; showGates?: boolean;
}) {
  const st = displayStatus(claim);
  const held = claim.gate_log.filter((g) => !g.ok);
  return (
    <article className={`receipt receipt-${st}`}>
      <header className="receipt-head">
        <StatusChip status={st} />
        <span className="receipt-kind">{claim.kind === "Fact" ? "Stated in source" : "Inference"}</span>
        <Confidence value={claim.confidence} />
      </header>
      <p className="receipt-claim">
        <EntityChip id={idOf(claim.source)} onSelect={onSelect} />{" "}
        <span className="predicate">{predicateLabel(claim.predicate)}</span>{" "}
        <EntityChip id={idOf(claim.target)} onSelect={onSelect} />
        {claim.date && <span className="receipt-date"> · {claim.date}</span>}
      </p>
      <blockquote className="receipt-quote">“{claim.quote}”</blockquote>
      {claim.rationale && (
        <p className="receipt-rationale"><strong>Why it is only inferred:</strong> {claim.rationale}</p>
      )}
      <footer className="receipt-cite">
        <span>{claim.work}{claim.volume ? `, vol. ${claim.volume}` : ""} ({claim.year}), “{claim.source_title}”, </span>
        <span className="mono">p. {claim.page} · {claim.citation_ref}</span>
        <span className="receipt-links">
          <Link to={`/archive/${claim.source_id}#${claim.passage_id}`}>Read the passage</Link>
          <Link to={`/claim/${claim.id}`}>Ledger entry</Link>
        </span>
      </footer>
      {(showGates || st === "review") && held.length > 0 && (
        <ul className="receipt-gates">
          {held.map((g) => <li key={g.gate}>Held by the <b>{g.gate}</b> check: {g.detail}</li>)}
        </ul>
      )}
      {showGates && (
        <ul className="gate-list">
          {claim.gate_log.map((g) => (
            <li key={g.gate} className={g.ok ? "ok" : "held"}>
              <span aria-hidden="true">{g.ok ? "✓" : "◷"}</span> <b>{g.gate}</b> {g.detail}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

export function StatusLegend() {
  return (
    <ul className="status-legend">
      {(Object.keys(STATUS_META) as DisplayStatus[]).filter((s) => s !== "disputed").map((s) => (
        <li key={s}><StatusChip status={s} /> <span className="muted">{STATUS_META[s].help}</span></li>
      ))}
    </ul>
  );
}
