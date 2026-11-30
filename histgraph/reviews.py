"""Human review decisions that survive a rebuild.

A decision is stored in `data/reviews.yaml`, keyed by a stable hash of the claim (not the database id, which
changes on every fresh build). `build` re-applies them after verification, and only to claims still held for
review, so a claim that later fails a gate cannot be waved through.
"""
from __future__ import annotations

from datetime import date
from pathlib import Path

import yaml

from .keys import claim_key
from .store import GraphStore

DECISIONS = ("approve", "reject")


def load_reviews(path: Path) -> list[dict]:
    path = Path(path)
    if not path.exists():
        return []
    data = yaml.safe_load(path.read_text()) or {}
    return list(data.get("reviews") or [])


def save_reviews(path: Path, reviews: list[dict]) -> None:
    header = ("# Human review decisions, applied by `histgraph build` after verification.\n"
              "# Add them with `histgraph review approve|reject ID` or `histgraph review apply decisions.json`.\n")
    body = yaml.safe_dump({"reviews": sorted(reviews, key=lambda r: r["key"])},
                          sort_keys=False, allow_unicode=True, width=120)
    Path(path).write_text(header + body)


def merge_reviews(existing: list[dict], new: list[dict]) -> list[dict]:
    """New decisions replace older ones for the same claim."""
    by_key = {r["key"]: r for r in existing}
    for r in new:
        if r.get("decision") not in DECISIONS:
            raise ValueError(f"decision for {r.get('key')!r} must be one of {DECISIONS}")
        by_key[r["key"]] = {"key": r["key"], "decision": r["decision"],
                            "reviewer": r.get("reviewer") or "reviewer", "note": r.get("note") or "",
                            "date": r.get("date") or date.today().isoformat()}
    return list(by_key.values())


def apply_reviews(store: GraphStore, reviews: list[dict]) -> dict:
    """Apply decisions to claims still in review_needed. Returns counts and the keys that matched nothing."""
    held = {claim_key(c): c for c in store.review_queue()}
    out = {"approved": 0, "rejected": 0, "stale": []}
    for r in reviews:
        c = held.get(r["key"])
        if c is None:
            out["stale"].append(r["key"])
            continue
        approve = r["decision"] == "approve"
        try:
            store.review(c["id"], approve=approve, reviewer=r.get("reviewer") or "reviewer",
                         note=r.get("note") or "")
        except ValueError:
            out["stale"].append(r["key"])
            continue
        out["approved" if approve else "rejected"] += 1
    return out
