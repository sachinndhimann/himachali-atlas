"""End-to-end build: sources -> extraction -> verification gates -> graph store."""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

from .extract.base import Extractor
from .models import Claim
from .places import load_places, verify_place
from .reviews import apply_reviews, load_reviews
from .sources import load_entities, load_sources
from .store import GraphStore
from .verify import EntityIndex, VerifyConfig, verify_claim


@dataclass
class BuildReport:
    claims: list[Claim] = field(default_factory=list)
    reviews: dict = field(default_factory=dict)
    places: list = field(default_factory=list)

    @property
    def counts(self) -> Counter:
        return Counter(c.status.value for c in self.claims)

    def summary(self) -> str:
        lines = [f"{len(self.claims)} claims: " + ", ".join(f"{k} {v}" for k, v in sorted(self.counts.items()))]
        for c in self.claims:
            failed = [g for g in c.gate_log if not g["ok"]]
            why = "; ".join(f"{g['gate']}: {g['detail']}" for g in failed) or "all gates passed"
            lines.append(f"  [{c.status.value:13}] {c.kind.value:8} {c.subject} -{c.predicate}-> {c.object}  ({why})")
        if self.reviews:
            r = self.reviews
            lines.append(f"  reviews applied: {r['approved']} approved, {r['rejected']} rejected, "
                         f"{len(r['stale'])} stale")
        if self.places:
            held = [p for p in self.places if p["status"] != "published"]
            lines.append(f"  places: {len(self.places) - len(held)} published, {len(held)} held")
            for p in held:
                why = "; ".join(g["detail"] for g in p["gate_log"] if not g["ok"])
                lines.append(f"    held: {p['name']} ({why})")
        return "\n".join(lines)


def build(data_dir: Path, store: GraphStore, extractors: list[Extractor],
          config: VerifyConfig | None = None) -> BuildReport:
    data_dir = Path(data_dir)
    sources = load_sources(data_dir / "sources")
    entities = load_entities(data_dir / "entities.yaml")

    # Every master entity must itself be attested by a real passage.
    for e in entities:
        sid, _, pid = e.evidence.partition("#")
        if sid not in sources or sources[sid].passage(pid) is None:
            raise ValueError(f"entity {e.id!r} cites missing evidence {e.evidence!r}")

    for s in sources.values():
        store.upsert_source(s)
    for e in entities:
        store.upsert_entity(e)

    index = EntityIndex(entities)
    report = BuildReport()
    for source in sources.values():
        for extractor in extractors:
            for claim in extractor.extract(source, entities):
                verify_claim(claim, sources, index, config)
                store.add_claim(claim)
                report.claims.append(claim)
    report.reviews = apply_reviews(store, load_reviews(data_dir / "reviews.yaml"))
    entity_ids = {e.id for e in entities}
    report.places = [verify_place(p, sources, entity_ids) for p in load_places(data_dir / "places.yaml")]
    store.set_places(report.places)
    return report
