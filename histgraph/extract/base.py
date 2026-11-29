from __future__ import annotations

from typing import Protocol

from ..models import Claim, Entity, Source


class Extractor(Protocol):
    name: str

    def extract(self, source: Source, entities: list[Entity]) -> list[Claim]:
        """Return candidate claims for one source. They will be verified afterwards."""
        ...
