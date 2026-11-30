import React, { useMemo } from "react";
import { useAtlas } from "../data";
import { idOf, predicateLabel } from "../meta";
import { degreeMap } from "../graphStyle";

const shortSource = (id: string) => id.replace("-gazetteer", "").replace("imperial-", "");

/** What an AI assistant gets back from the atlas's MCP server for one entity: each fact with its source id and page.
 *  It is built from the published links in graph.json (the same data the server reads), not a live call. */
export default function McpCard({ entityId, limit = 6 }: { entityId?: string | null; limit?: number }) {
  const { graph, byId } = useAtlas();
  const published = useMemo(() => graph.links.filter((l) => l.status === "published"), [graph]);
  const id = useMemo(() => {
    if (entityId && byId[entityId]) return entityId;
    const d = degreeMap(published);
    return Object.entries(d).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }, [entityId, byId, published]);
  if (!id) return null;
  const rows = published.filter((l) => idOf(l.source) === id || idOf(l.target) === id);
  const sources = new Set(rows.map((r) => r.source_id));
  return (
    <aside className="mcp-card" aria-label="Sample answer from the atlas MCP server">
      <p className="mcp-head"><i className="mcp-dot" />MCP RESPONSE</p>
      <h3 className="mcp-title">{byId[id].name} across {sources.size} {sources.size === 1 ? "source" : "sources"}</h3>
      <p className="mcp-call">get_relationships(“{id}”)</p>
      <ul className="mcp-rows">
        {rows.slice(0, limit).map((r) => {
          const other = idOf(r.source) === id ? byId[idOf(r.target)] : byId[idOf(r.source)];
          return (
            <li key={r.key}>
              <span className="mcp-fact">{predicateLabel(r.predicate)} · {other?.name}</span>
              <span className="mcp-ref">{shortSource(r.source_id)}:p{r.page}</span>
            </li>
          );
        })}
      </ul>
      {rows.length > limit && <p className="mcp-more">+ {rows.length - limit} more, each with a quote</p>}
    </aside>
  );
}
