from __future__ import annotations

from pathlib import Path

from ..models import Claim, Entity, Source
from ..sources import load_claims


class CuratedExtractor:
    """Reads hand-curated claims from a YAML file (same shape as LLM output).

    Useful offline, for tests, and for historians who prefer to extract by hand.
    """

    name = "manual-curation"

    def __init__(self, path: Path):
        self.claims = load_claims(path)

    def extract(self, source: Source, entities: list[Entity]) -> list[Claim]:
        return [c for c in self.claims if c.citation.split("#", 1)[0] == source.id]
