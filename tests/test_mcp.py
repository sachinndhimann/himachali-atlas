import asyncio
import json
from pathlib import Path

from histgraph import mcp_server
from histgraph.extract.curated import CuratedExtractor
from histgraph.pipeline import build
from histgraph.store import GraphStore

DATA = Path(__file__).resolve().parent.parent / "data"


def test_mcp_tools_return_citations(tmp_path):
    db = tmp_path / "g.db"
    build(DATA, GraphStore(db), [CuratedExtractor(DATA / "claims" / "curated.yaml")])
    mcp_server.DB_PATH, mcp_server._store = db, None

    async def run():
        tools = {t.name for t in await mcp_server.mcp.list_tools()}
        assert {"search_entities", "get_relationships", "find_connection", "get_source_passage"} <= tools
        result = await mcp_server.mcp.call_tool("get_relationships", {"entity_id": "chamba-state"})
        return result

    result = asyncio.run(run())
    text = json.dumps(result, default=lambda o: getattr(o, "__dict__", str(o)))
    assert "p. 813" in text and "Mogul empire" in text
    rels = mcp_server.get_relationships("chamba-state")["relationships"]
    assert rels and all(r["citation"] and r["quote"] for r in rels)
    assert all(r["status"] == "published" for r in rels)
