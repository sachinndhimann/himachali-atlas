import shutil
from pathlib import Path

from histgraph.extract.curated import CuratedExtractor
from histgraph.ontology import Status
from histgraph.pipeline import build
from histgraph.reviews import load_reviews, merge_reviews, save_reviews
from histgraph.store import GraphStore

DATA = Path(__file__).resolve().parent.parent / "data"


def run(data_dir):
    store = GraphStore(":memory:")
    report = build(data_dir, store, [CuratedExtractor(data_dir / "claims" / "curated.yaml")])
    return store, report


def test_claim_keys_are_stable_across_rebuilds():
    a = {c["key"] for c in run(DATA)[0].review_queue()}
    b = {c["key"] for c in run(DATA)[0].review_queue()}
    assert a == b and len(a) >= 3


def test_decision_survives_rebuild_and_only_touches_held_claims(tmp_path):
    data = tmp_path / "data"
    shutil.copytree(DATA, data)
    store, _ = run(data)
    held = store.review_queue()[0]
    rejected = next(c for c in store.claims(statuses=(Status.REJECTED.value,)))
    save_reviews(data / "reviews.yaml", merge_reviews([], [
        {"key": held["key"], "decision": "approve", "reviewer": "Test", "note": "checked the passage"},
        {"key": rejected["key"], "decision": "approve"},          # failed a hard gate: must not publish
        {"key": "000000000000", "decision": "reject"},             # matches nothing
    ]))
    store, report = run(data)
    again = store.claim(next(c["id"] for c in store.claims(statuses=(Status.PUBLISHED.value,))
                             if c["key"] == held["key"]))
    assert again["status"] == "published" and again["reviewer"] == "Test"
    assert again["kind"] == held["kind"]                          # approval keeps an Inferred link Inferred
    assert report.reviews["approved"] == 1 and len(report.reviews["stale"]) == 2
    assert all(c["key"] != rejected["key"] for c in store.claims(statuses=(Status.PUBLISHED.value,)))


def test_newer_decision_replaces_older():
    merged = merge_reviews([{"key": "k", "decision": "approve", "reviewer": "a", "note": "", "date": "2026-01-01"}],
                           [{"key": "k", "decision": "reject", "reviewer": "b"}])
    assert len(merged) == 1 and merged[0]["decision"] == "reject"


def test_empty_file_is_fine(tmp_path):
    assert load_reviews(tmp_path / "missing.yaml") == []
