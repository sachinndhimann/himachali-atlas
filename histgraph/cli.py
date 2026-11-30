"""Command line: histgraph build | review | export | stats | mcp"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from .extract.curated import CuratedExtractor
from .pipeline import build
from .store import GraphStore
from .verify import VerifyConfig


def _store(args) -> GraphStore:
    Path(args.db).parent.mkdir(parents=True, exist_ok=True)
    return GraphStore(args.db)


def cmd_build(args) -> int:
    if args.fresh and Path(args.db).exists():
        Path(args.db).unlink()
    store = _store(args)
    extractors = []
    for path in args.claims:
        extractors.append(CuratedExtractor(Path(path)))
    if args.llm:
        from .extract.claude import ClaudeExtractor
        extractors.append(ClaudeExtractor(model=args.model))
    if not extractors:
        print("nothing to extract with: pass --claims FILE and/or --llm", file=sys.stderr)
        return 2
    report = build(Path(args.data), store, extractors,
                   VerifyConfig(confidence_threshold=args.threshold))
    print(report.summary())
    _export(store, Path(args.out))
    return 0


def _export(store: GraphStore, out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    (out / "graph.json").write_text(json.dumps(store.export_graph(), ensure_ascii=False, indent=1))
    (out / "graph.cypher").write_text(store.export_cypher())
    viewer = Path(__file__).resolve().parent.parent / "web" / "public"
    if viewer.is_dir():
        (viewer / "graph.json").write_text(json.dumps(store.export_graph(), ensure_ascii=False, indent=1))
    print(f"wrote {out/'graph.json'} and {out/'graph.cypher'}")


def cmd_export(args) -> int:
    _export(_store(args), Path(args.out))
    return 0


def cmd_review(args) -> int:
    store = _store(args)
    if args.action == "list":
        for c in store.review_queue():
            held = ", ".join(g["gate"] for g in c["gate_log"] if not g["ok"])
            print(f"#{c['id']:<4} {c['kind']:8} {c['subject']} -{c['predicate']}-> {c['object']}"
                  f"  conf {c['confidence']:.2f}  held by: {held}")
            print(f"       “{c['quote']}”  {c['citation']}")
            if c["rationale"]:
                print(f"       rationale: {c['rationale']}")
        return 0
    reviewer = args.reviewer or os.environ.get("USER", "reviewer")
    try:
        c = store.review(args.id, approve=args.action == "approve", reviewer=reviewer, note=args.note or "")
    except (KeyError, ValueError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    print(f"#{c['id']} is now {c['status']} ({c['kind']})")
    _export(store, Path(args.out))
    return 0


def cmd_stats(args) -> int:
    print(json.dumps(_store(args).stats(), indent=2))
    return 0


def cmd_mcp(args) -> int:
    os.environ["HISTGRAPH_DB"] = args.db
    from . import mcp_server
    mcp_server.DB_PATH = Path(args.db)
    mcp_server.main()
    return 0


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="histgraph", description=__doc__)
    p.add_argument("--db", default=os.environ.get("HISTGRAPH_DB", "build/graph.db"))
    p.add_argument("--out", default="build")
    sub = p.add_subparsers(dest="cmd", required=True)

    b = sub.add_parser("build", help="extract, verify and load claims into the graph")
    b.add_argument("--data", default="data")
    b.add_argument("--claims", nargs="*", default=["data/claims/curated.yaml", "data/claims/kangra-gazetteer.yaml", "data/claims/mandi-gazetteer.yaml"])
    b.add_argument("--llm", action="store_true", help="also extract with Claude (needs ANTHROPIC_API_KEY)")
    b.add_argument("--model", default="claude-opus-5-5")
    b.add_argument("--threshold", type=float, default=0.75)
    b.add_argument("--fresh", action="store_true", help="delete the database first")
    b.set_defaults(func=cmd_build)

    r = sub.add_parser("review", help="list, approve or reject review_needed claims")
    r.add_argument("action", choices=["list", "approve", "reject"])
    r.add_argument("id", type=int, nargs="?")
    r.add_argument("--note")
    r.add_argument("--reviewer")
    r.set_defaults(func=cmd_review)

    sub.add_parser("export", help="write graph.json and graph.cypher").set_defaults(func=cmd_export)
    sub.add_parser("stats").set_defaults(func=cmd_stats)
    sub.add_parser("mcp", help="run the MCP server on stdio").set_defaults(func=cmd_mcp)

    args = p.parse_args(argv)
    if getattr(args, "action", None) in ("approve", "reject") and args.id is None:
        p.error("review approve/reject needs a claim id")
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
