import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Claim, Entity, Graph } from "./types";
import { idOf } from "./meta";

interface Atlas {
  graph: Graph;
  byId: Record<string, Entity>;
  claimsOf: (entityId: string) => Claim[];
  search: (q: string, limit?: number) => Entity[];
}

const Ctx = createContext<Atlas | null>(null);

export function AtlasProvider({ children }: { children: React.ReactNode }) {
  const [graph, setGraph] = useState<Graph | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("graph.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setGraph)
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  const value = useMemo<Atlas | null>(() => {
    if (!graph) return null;
    const byId = Object.fromEntries(graph.nodes.map((n) => [n.id, n]));
    const claimsOf = (id: string) => graph.links.filter((l) => idOf(l.source) === id || idOf(l.target) === id);
    const search = (q: string, limit = 8) => {
      const s = q.trim().toLowerCase();
      if (!s) return [];
      return graph.nodes
        .filter((n) => n.name.toLowerCase().includes(s) || n.aliases.some((a) => a.toLowerCase().includes(s)))
        .sort((a, b) => Number(!a.name.toLowerCase().startsWith(s)) - Number(!b.name.toLowerCase().startsWith(s)))
        .slice(0, limit);
    };
    return { graph, byId, claimsOf, search };
  }, [graph]);

  if (error) {
    return (
      <div className="container section">
        <h2>The archive could not be opened</h2>
        <p className="muted">graph.json failed to load ({error}). Run <code>histgraph build</code> to export it.</p>
      </div>
    );
  }
  if (!value) return <div className="container section muted">Opening the archive…</div>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAtlas(): Atlas {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAtlas outside AtlasProvider");
  return v;
}
