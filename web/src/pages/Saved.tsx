import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useAtlas } from "../data";
import { useAuth, type SavedItem } from "../auth";

function Row({ item }: { item: SavedItem }) {
  const { graph, byId } = useAtlas();
  const { save, unsave } = useAuth();
  const [note, setNote] = useState(item.note);
  const [dirty, setDirty] = useState(false);
  let title = item.ref, to = "/";
  if (item.kind === "entity") { title = byId[item.ref]?.name ?? item.ref; to = `/entity/${item.ref}`; }
  else if (item.kind === "place") { title = graph.places?.find((p) => p.id === item.ref)?.name ?? item.ref; to = "/map"; }
  else if (item.kind === "source") { title = graph.sources.find((s) => s.id === item.ref)?.title ?? item.ref; to = `/archive/${item.ref}`; }
  else { const c = graph.links.find((l) => l.key === item.ref); title = c ? `${c.subject} ${c.predicate.replace(/_/g, " ").toLowerCase()} ${c.object}` : item.ref; to = c ? `/claim/${c.id}` : "/ledger"; }
  return (
    <li className="card saved-row">
      <div className="saved-head"><span className="chip">{item.kind}</span><Link to={to}>{title}</Link></div>
      <label className="small muted" htmlFor={`n-${item.kind}-${item.ref}`}>Your note (only you see this)</label>
      <textarea id={`n-${item.kind}-${item.ref}`} value={note} maxLength={2000} rows={2}
        onChange={(e) => { setNote(e.target.value); setDirty(true); }} />
      <div className="saved-actions">
        <button type="button" className="btn btn-brand" disabled={!dirty} onClick={() => save(item.kind, item.ref, note).then(() => setDirty(false))}>Save note</button>
        <button type="button" className="btn btn-quiet" onClick={() => unsave(item.kind, item.ref)}>Remove</button>
      </div>
    </li>
  );
}

export default function Saved() {
  const { enabled, user, saved } = useAuth();
  return (
    <div className="container section">
      <p className="eyebrow">My atlas</p>
      <h1>Saved places, people and claims</h1>
      {!enabled && <p className="lede">Accounts are not switched on for this deployment.</p>}
      {enabled && !user && <p className="lede">Sign in with Google (top right) to keep a private list of what you want to come back to, with your own notes.</p>}
      {user && saved.length === 0 && <p className="lede">Nothing saved yet. Use the Save button on a person, place, source or claim.</p>}
      {user && saved.length > 0 && <ul className="saved-list">{saved.map((s) => <Row key={`${s.kind}:${s.ref}`} item={s} />)}</ul>}
      <p className="muted small">Your notes are private and never change the evidence.</p>
    </div>
  );
}
