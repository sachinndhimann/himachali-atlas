"""Map points and boxes, each tied to a gazetteer passage that states the coordinates.

A place is published only if (1) its quote is verbatim in the cited passage, (2) the
quote reads as coordinates and those match the degrees and minutes declared in
data/places.yaml, and (3) the result lies inside Himachal Pradesh. Anything else is
held, with the reason, and is not drawn on the map.
"""
from __future__ import annotations

import re
from pathlib import Path

import yaml

from .models import Source
from .verify import normalize

# The OCR prints the degree sign as "0" (or as "°"), so "310 52'" is 31 deg 52 min.
_D = r"(\d{2})[°0o]?\s*(\d{1,2})\s*['’]"
POINT_RE = re.compile(rf"{_D}\s*N\.?\s+and\s+{_D}\s*E")
BOX_RE = re.compile(rf"{_D}\s+and\s+{_D}\s*N\.?\s+and\s+{_D}\s+and\s+{_D}\s*E")

# Generous box around Himachal Pradesh (about 30.4-33.3 N, 75.5-79.0 E).
LAT_RANGE = (30.3, 33.3)
LON_RANGE = (75.5, 79.1)


def _dec(deg: int | str, minutes: int | str) -> float:
    return round(int(deg) + int(minutes) / 60, 4)


def read_quote(kind: str, quote: str) -> dict | None:
    """Degrees and minutes as the quote prints them, or None if it is unreadable."""
    q = re.sub(r"\s+", " ", quote)
    if kind == "point":
        m = POINT_RE.search(q)
        if not m:
            return None
        a, b, c, d = (int(x) for x in m.groups())
        return {"lat": [a, b], "lon": [c, d]}
    m = BOX_RE.search(q)
    if not m:
        return None
    a, b, c, d, e, f, g, h = (int(x) for x in m.groups())
    return {"lat": [[a, b], [c, d]], "lon": [[e, f], [g, h]]}


def load_places(path: Path) -> list[dict]:
    path = Path(path)
    if not path.exists():
        return []
    return yaml.safe_load(path.read_text(encoding="utf-8")).get("places") or []


def _gate(name: str, ok: bool, detail: str) -> dict:
    return {"gate": name, "ok": ok, "detail": detail}


def verify_place(raw: dict, sources: dict[str, Source], entity_ids: set[str]) -> dict:
    """Run the gates for one place and return the record the atlas draws from."""
    log: list[dict] = []
    kind = raw.get("kind", "point")
    src = sources.get(raw.get("source", ""))
    passage = src.passage(raw.get("passage", "")) if src else None

    log.append(_gate("citation", passage is not None, "source and passage exist" if passage else
                     f"unknown source/passage {raw.get('source')}#{raw.get('passage')}"))
    verbatim = bool(passage) and normalize(raw["quote"]) in normalize(passage.text)
    log.append(_gate("quote", verbatim, "quote is verbatim in the passage" if verbatim else
                     "quote is not in the cited passage"))
    if raw.get("entity"):
        known = raw["entity"] in entity_ids
        log.append(_gate("entity", known, f"links to {raw['entity']}" if known else
                         f"unknown entity {raw['entity']}"))

    read = read_quote(kind, raw["quote"])
    declared = {"lat": raw.get("lat"), "lon": raw.get("lon")}
    if read is None:
        log.append(_gate("reading", False, "the quote does not read as coordinates (damaged in the scan)"))
    elif read != declared:
        log.append(_gate("reading", False, f"declared {declared} but the quote reads {read}"))
    else:
        log.append(_gate("reading", True, "declared degrees and minutes match the quote"))

    out = {"id": raw["id"], "name": raw["name"], "entity": raw.get("entity"), "kind": kind,
           "source_id": raw.get("source"), "passage_id": raw.get("passage"), "quote": raw["quote"],
           "page": passage.page if passage else None, "note": raw.get("note", ""),
           "citation": src.cite(passage) if src and passage else None,
           "source_title": src.title if src else None, "url": src.url if src else None}

    coords_ok = read is not None and read == declared
    if coords_ok:
        if kind == "point":
            out["lat"], out["lon"] = _dec(*read["lat"]), _dec(*read["lon"])
            lats, lons = [out["lat"]], [out["lon"]]
        else:
            (s, n), (w, e) = (tuple(_dec(*p) for p in read["lat"]), tuple(_dec(*p) for p in read["lon"]))
            out["bbox"] = [s, w, n, e]
            lats, lons = [s, n], [w, e]
        inside = all(LAT_RANGE[0] <= v <= LAT_RANGE[1] for v in lats) and \
            all(LON_RANGE[0] <= v <= LON_RANGE[1] for v in lons)
        log.append(_gate("range", inside, "inside Himachal Pradesh" if inside else
                         f"outside Himachal Pradesh (lat {lats}, lon {lons})"))
    out["gate_log"] = log
    out["status"] = "published" if all(g["ok"] for g in log) else "review_needed"
    return out
