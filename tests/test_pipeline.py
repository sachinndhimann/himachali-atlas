from pathlib import Path

import pytest

from histgraph.extract.curated import CuratedExtractor
from histgraph.models import Claim
from histgraph.ontology import LinkKind, Status
from histgraph.pipeline import build
from histgraph.sources import load_entities, load_sources
from histgraph.store import GraphStore
from histgraph.verify import EntityIndex, verify_claim

DATA = Path(__file__).resolve().parent.parent / "data"


@pytest.fixture(scope="module")
def built():
    store = GraphStore(":memory:")
    report = build(DATA, store, [CuratedExtractor(DATA / "claims" / "curated.yaml")])
    return store, report


@pytest.fixture(scope="module")
def ctx():
    return load_sources(DATA / "sources"), EntityIndex(load_entities(DATA / "entities.yaml"))


def claim(**kw) -> Claim:
    base = dict(subject="Mahmud of Ghazni", predicate="PARTICIPANT_IN", object="Capture of Kangra Fort (1009)",
                kind=LinkKind.FACT, confidence=0.95, citation="eb1911-kangra#p1",
                quote="Mahmud of Ghazni took the fort in 1009")
    base.update(kw)
    return Claim(**base)


def test_good_fact_is_published(ctx):
    assert verify_claim(claim(), *ctx).status is Status.PUBLISHED


def test_quote_must_be_verbatim(ctx):
    c = verify_claim(claim(quote="Mahmud of Ghazni conquered Kangra in 1009"), *ctx)
    assert c.status is Status.REJECTED
    assert c.gate_log[-1]["gate"] == "citation"


def test_quote_must_be_in_the_cited_passage(ctx):
    c = verify_claim(claim(citation="eb1911-kangra#p2"), *ctx)
    assert c.status is Status.REJECTED


def test_missing_passage_is_rejected(ctx):
    assert verify_claim(claim(citation="eb1911-kangra#p9"), *ctx).status is Status.REJECTED


def test_unknown_predicate_is_rejected(ctx):
    assert verify_claim(claim(predicate="CONQUERED"), *ctx).status is Status.REJECTED


def test_invented_entity_is_rejected(ctx):
    c = verify_claim(claim(subject="Raja Sansar Chand"), *ctx)
    assert c.status is Status.REJECTED


def test_new_entity_named_in_source_is_held(ctx):
    c = verify_claim(claim(subject="Yarkandi merchants", citation="eb1911-kangra#p2",
                           quote="attracts a small concourse of Yarkandi merchants"), *ctx)
    assert c.status is Status.REVIEW_NEEDED
    assert any(g["gate"] == "entity" and not g["ok"] for g in c.gate_log)


def test_low_confidence_is_held(ctx):
    assert verify_claim(claim(confidence=0.5), *ctx).status is Status.REVIEW_NEEDED


def test_inferred_is_held_and_never_becomes_fact(ctx):
    c = verify_claim(claim(kind=LinkKind.INFERRED, rationale="test"), *ctx)
    assert c.status is Status.REVIEW_NEEDED and c.kind is LinkKind.INFERRED


def test_inferred_without_rationale_is_held(ctx):
    c = verify_claim(claim(kind=LinkKind.INFERRED), *ctx)
    assert any(g["detail"] == "Inferred link has no rationale" for g in c.gate_log)


def test_every_published_edge_has_a_receipt(built):
    store, _ = built
    edges = store.claims()
    assert edges
    for e in edges:
        assert e["citation"] and e["page"] and e["quote"]
        assert e["quote"].casefold() in " ".join(e["passage_text"].split()).casefold()


def test_every_entity_is_attested(built):
    store, _ = built
    for n in store.export_graph()["nodes"]:
        assert n["evidence_citation"], n["id"]


def test_curated_test_cases_are_stopped(built):
    _, report = built
    tests = [c for c in report.claims if (c.note or "").startswith("TEST")]
    assert tests and all(c.status is Status.REJECTED for c in tests)


def test_review_approve_keeps_inferred(built):
    store, _ = built
    item = next(c for c in store.review_queue() if c["kind"] == "Inferred")
    out = store.review(item["id"], approve=True, reviewer="test")
    assert out["status"] == "published" and out["kind"] == "Inferred"


def test_rejected_cannot_be_approved(built):
    store, _ = built
    rejected = store.claims(statuses=("rejected",))[0]
    with pytest.raises(ValueError):
        store.review(rejected["id"], approve=True, reviewer="test")


def test_path_uses_facts_by_default(built):
    store, _ = built
    path = store.find_path("mahmud-of-ghazni", "kangra")
    assert path and all(e["kind"] == "Fact" for e in path)


def test_cypher_export(built):
    store, _ = built
    cy = store.export_cypher()
    assert "MERGE (n:Entity:Ruler {id: \"marut\"})" in cy
    assert ":FOUNDED_BY" in cy
