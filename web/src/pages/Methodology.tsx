import React from "react";
import { Link } from "react-router-dom";
import { useAtlas } from "../data";
import { StatusLegend } from "../components/Receipt";

const GATES = [
  ["Schema", "The relationship type exists and fits both entities (a ruler cannot be the place that was visited).", "Rejected"],
  ["Citation", "The cited passage exists and the quote appears in it word for word.", "Rejected"],
  ["Entity", "Both entities are in the master list. A name the source never mentions is treated as invented.", "Rejected, or held as a new-entity candidate"],
  ["Grounding", "Both entities are actually named in the cited source.", "Held for review"],
  ["Kind", "Inferred links need a written rationale and a reviewer's sign-off.", "Held for review"],
  ["Confidence", "Extraction confidence is at least 0.75.", "Held for review"],
];

export default function Methodology() {
  const { graph } = useAtlas();
  return (
    <div className="container section prose">
      <p className="eyebrow">Methodology</p>
      <h1>How a claim earns its place</h1>
      <p className="lede">Historical claims enter the atlas only with a receipt: the source, the page, and the exact words. Software checks every receipt; people sign off anything uncertain.</p>
      <h2 className="h-sm">The six checks</h2>
      <table className="gates-table">
        <thead><tr><th>Check</th><th>What it tests</th><th>If it fails</th></tr></thead>
        <tbody>{GATES.map(([g, t, f]) => <tr key={g}><td><b>{g}</b></td><td>{t}</td><td>{f}</td></tr>)}</tbody>
      </table>
      <p>Only a claim that clears all six is published, and it is always a stated fact. Approval by a reviewer never turns an inference into a fact; it stays marked as inferred everywhere it appears.</p>
      <h2 className="h-sm">Statuses</h2>
      <StatusLegend />
      <h2 className="h-sm">Sources in this prototype</h2>
      <p>The sample data comes from {graph.sources.length} public-domain entries of the 1911 Encyclopædia Britannica, which themselves cite the Kangra District Gazetteer (1906) and the Mandi State Gazetteer (1908). Those gazetteers are the next texts to be digitised. See the <Link to="/archive">archive</Link> and the <Link to="/ledger">Evidence Ledger</Link>.</p>
    </div>
  );
}
