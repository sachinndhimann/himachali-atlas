import React, { useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAtlas } from "../data";
import { TYPE_META } from "../meta";

export default function SearchBox({ compact = false, onPick }: { compact?: boolean; onPick?: (id: string) => void }) {
  const { search, claimsOf } = useAtlas();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const nav = useNavigate();
  const listId = useId();
  const results = search(q);

  const pick = (id: string) => {
    setQ(""); setOpen(false);
    if (onPick) onPick(id);
    else nav(`/entity/${id}`);
  };

  return (
    <div className={`search ${compact ? "compact" : ""}`}>
      <svg className="search-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
      <input
        type="search"
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={listId}
        aria-label="Search the atlas"
        placeholder={compact ? "Search…" : "Search rulers, places, kingdoms, events…"}
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Enter" && results[active]) pick(results[active].id);
          if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && q && (
        <ul className="search-results" id={listId} role="listbox">
          {results.length === 0 && <li className="search-empty">Nothing in the archive matches “{q}” yet.</li>}
          {results.map((r, i) => (
            <li key={r.id} role="option" aria-selected={i === active} className={i === active ? "active" : ""}
                onMouseDown={() => pick(r.id)} onMouseEnter={() => setActive(i)}>
              <span className="dot" style={{ background: TYPE_META[r.type].color }} />
              <span className="sr-name">{r.name}</span>
              <span className="sr-meta">{TYPE_META[r.type].label} · {claimsOf(r.id).length} sourced links</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
