from pathlib import Path

from histgraph.places import read_quote, verify_place
from histgraph.sources import load_sources
from histgraph.store import GraphStore
from histgraph.extract.curated import CuratedExtractor
from histgraph.pipeline import build

DATA = Path(__file__).resolve().parent.parent / "data"
SOURCES = load_sources(DATA / "sources")


def place(**kw):
    base = {"id": "t", "name": "T", "kind": "point", "source": "igi-1908-vol17", "passage": "p158",
            "quote": "situated in 31° 43' N. and 76° 58' E.", "lat": [31, 43], "lon": [76, 58]}
    return verify_place({**base, **kw}, SOURCES, set())


def test_clean_point_is_published_with_decimal_degrees():
    p = place()
    assert p["status"] == "published" and p["lat"] == 31.7167 and p["lon"] == 76.9667
    assert p["page"] == "158" and "XVII" in p["citation"]


def test_ocr_zero_for_degree_sign_is_read():
    assert read_quote("point", "situated in 310 52' N. and 760 20' E.") == {"lat": [31, 52], "lon": [76, 20]}


def test_quote_not_in_passage_is_held():
    p = place(quote="situated in 31° 44' N. and 76° 58' E.", lat=[31, 44])
    assert p["status"] == "review_needed" and not p["gate_log"][1]["ok"]


def test_declared_numbers_must_match_quote():
    p = place(lat=[31, 40])
    assert p["status"] == "review_needed" and "declared" in p["gate_log"][-1]["detail"]


def test_outside_himachal_is_held():
    p = place(source="igi-1908-vol14", passage="p397", quote="situated in 300 5' N. and 760 16' E.",
              lat=[30, 5], lon=[76, 16])
    assert p["status"] == "review_needed" and "outside" in p["gate_log"][-1]["detail"]


def test_damaged_ocr_is_held_not_guessed():
    p = place(source="igi-1908-vol10", passage="p133", quote="situated in 320 29' N. and 760 n' E.",
              lat=[32, 29], lon=[76, None])
    assert p["status"] == "review_needed" and "lat" not in p


def test_box_reads_four_corners():
    p = place(kind="box", source="igi-1908-vol14", passage="p396",
              quote="lying between 310 54' and 320 23' N. and 760 8' and 760 41' E.",
              lat=[[31, 54], [32, 23]], lon=[[76, 8], [76, 41]])
    assert p["status"] == "published" and p["bbox"][0] < p["bbox"][2]


def test_build_exports_places_and_holds_the_bad_ones():
    store = GraphStore(":memory:")
    build(DATA, store, [CuratedExtractor(DATA / "claims" / "curated.yaml")])
    by = {p["id"]: p for p in store.export_graph()["places"]}
    assert by["mandi-town"]["status"] == "published"
    assert by["kangra-town"]["status"] == "review_needed" and by["chamba-town"]["status"] == "review_needed"
