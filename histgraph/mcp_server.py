"""MCP server: lets AI agents query the graph, and makes them cite.

Every tool result carries, for each relationship, the source citation (work,
volume, page, passage), the verbatim quote, and whether the link is a Fact or
Inferred. The server instructions tell the agent to repeat those citations and
to say "Inferred" where the graph does.

Run:  histgraph mcp            (stdio, for Claude Desktop / Claude Code)
"""
from __future__ import annotations

import os
from pathlib import Path

from mcp.server.mcpserver import MCPServer

from .ontology import Status, describe
from .store import GraphStore

INSTRUCTIONS = """This server answers questions about the history of Himachal Pradesh from a
source-verified knowledge graph.

When you use it:
- Cite the `citation` (work, volume, page, passage) for every relationship you state, and quote the `quote` field where it helps.
- If a relationship's `kind` is "Inferred", say it is an inference and give the `rationale`. Never present it as a stated fact.
- Relationships with status "review_needed" are unverified. Only use them if the user asks, and label them as unverified.
- If the graph has no relationship that answers the question, say so. Do not fill the gap from memory.
"""

DB_PATH = Path(os.environ.get("HISTGRAPH_DB", "build/graph.db"))

mcp = MCPServer(name="himachali-atlas", instructions=INSTRUCTIONS)
_store: GraphStore | None = None


def store() -> GraphStore:
    global _store
    if _store is None:
        if not DB_PATH.exists():
            raise RuntimeError(f"graph database {DB_PATH} not found; run `histgraph build` first")
        _store = GraphStore(DB_PATH)
    return _store


def _edge(c: dict) -> dict:
    return {
        "claim_id": c["id"],
        "subject": c["subject_id"], "predicate": c["predicate"], "object": c["object_id"],
        "kind": c["kind"], "status": c["status"], "confidence": c["confidence"],
        "date": c["date"], "quote": c["quote"], "rationale": c["rationale"],
        "citation": c["citation"], "source_url": c["url"], "source_kind": c["source_kind"],
    }


def _statuses(include_unverified: bool) -> tuple[str, ...]:
    return (Status.PUBLISHED.value, Status.REVIEW_NEEDED.value) if include_unverified \
        else (Status.PUBLISHED.value,)


@mcp.tool()
def search_entities(query: str, limit: int = 10) -> list[dict]:
    """Find people, dynasties, states, sites and events by name or alias. Returns ids to use with the other tools."""
    out = []
    for e in store().search_entities(query, limit):
        e["evidence_citation"] = store()._cite_ref(e["evidence"])
        out.append(e)
    return out


@mcp.tool()
def get_relationships(entity_id: str, predicate: str | None = None, include_inferred: bool = True,
                      include_unverified: bool = False) -> dict:
    """All relationships of one entity, each with its source citation and verbatim quote.

    include_inferred: include links marked Inferred (reasoned, not stated by the source).
    include_unverified: include links still waiting for human review.
    """
    entity = store().entity(entity_id)
    if entity is None:
        return {"error": f"no entity {entity_id!r}; use search_entities first"}
    kinds = ("Fact", "Inferred") if include_inferred else ("Fact",)
    edges = store().claims(statuses=_statuses(include_unverified), kinds=kinds,
                           entity_id=entity_id, predicate=predicate)
    return {"entity": entity, "relationships": [_edge(c) for c in edges]}


@mcp.tool()
def find_connection(from_entity: str, to_entity: str, include_inferred: bool = False) -> dict:
    """Shortest chain of published relationships linking two entities, with a citation for each step."""
    path = store().find_path(from_entity, to_entity, include_inferred=include_inferred)
    if path is None:
        return {"found": False, "note": "No sourced connection in the graph. Do not invent one."}
    return {"found": True, "steps": [_edge(c) for c in path]}


@mcp.tool()
def get_source_passage(claim_id: int) -> dict:
    """The full source passage behind a relationship, so the agent can read the context itself."""
    c = store().claim(claim_id)
    return {"citation": c["citation"], "source_url": c["url"], "page": c["page"],
            "passage": c["passage_text"], "quote": c["quote"], "gate_log": c["gate_log"]}


@mcp.tool()
def review_queue() -> list[dict]:
    """Relationships held for human review, with the gate that held each one."""
    return [{**_edge(c), "held_by": [g for g in c["gate_log"] if not g["ok"]]}
            for c in store().review_queue()]


@mcp.tool()
def ontology() -> dict:
    """Entity types, relationship types and link kinds the graph uses."""
    return describe()


def main() -> None:
    mcp.run("stdio")


if __name__ == "__main__":
    main()
