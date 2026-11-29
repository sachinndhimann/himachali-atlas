"""Loading source documents, the master entity list and claim files from disk."""
from __future__ import annotations

import json
from pathlib import Path

import yaml

from .models import Claim, Entity, Passage, Source
from .ontology import EntityType, LinkKind


def load_source(path: Path) -> Source:
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    passages = [Passage(source_id=raw["id"], id=p["id"], page=str(p["page"]), text=p["text"])
                for p in raw["passages"]]
    return Source(
        id=raw["id"], title=raw["title"], work=raw["work"], year=int(raw["year"]),
        kind=raw.get("kind", "secondary"), license=raw["license"], url=raw["url"],
        volume=str(raw.get("volume", "")), notes=raw.get("notes", ""), passages=passages,
    )


def load_sources(directory: Path) -> dict[str, Source]:
    sources = [load_source(p) for p in sorted(Path(directory).glob("*.json"))]
    return {s.id: s for s in sources}


def load_entities(path: Path) -> list[Entity]:
    raw = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
    return [
        Entity(id=e["id"], name=e["name"], type=EntityType(e["type"]),
               evidence=e["evidence"], aliases=list(e.get("aliases") or []))
        for e in raw["entities"]
    ]


def load_claims(path: Path) -> list[Claim]:
    raw = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
    extractor = raw.get("extractor", "unknown")
    return [claim_from_dict(c, extractor) for c in raw["claims"]]


def claim_from_dict(c: dict, extractor: str) -> Claim:
    return Claim(
        subject=c["subject"], predicate=c["predicate"], object=c["object"],
        kind=LinkKind(c.get("kind", "Inferred")), confidence=float(c.get("confidence", 0.0)),
        citation=c["citation"], quote=c["quote"], extractor=c.get("extractor", extractor),
        date=c.get("date"), rationale=c.get("rationale"), note=c.get("note"),
    )
