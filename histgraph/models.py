"""Plain data types shared across the pipeline."""
from __future__ import annotations

from dataclasses import dataclass, field

from .ontology import EntityType, LinkKind, Status


@dataclass
class Passage:
    source_id: str
    id: str
    page: str
    text: str

    @property
    def ref(self) -> str:
        return f"{self.source_id}#{self.id}"


@dataclass
class Source:
    id: str
    title: str
    work: str
    year: int
    kind: str              # "primary" or "secondary"
    license: str
    url: str
    volume: str = ""
    notes: str = ""
    passages: list[Passage] = field(default_factory=list)

    def passage(self, pid: str) -> Passage | None:
        return next((p for p in self.passages if p.id == pid), None)

    def cite(self, passage: Passage) -> str:
        """Human citation string, e.g. for an AI agent's answer."""
        vol = f", vol. {self.volume}" if self.volume else ""
        return f"{self.work}{vol} ({self.year}), “{self.title}”, p. {passage.page}, passage {passage.id}"


@dataclass
class Entity:
    id: str
    name: str
    type: EntityType
    evidence: str                     # "<source_id>#<passage_id>"
    aliases: list[str] = field(default_factory=list)


@dataclass
class Claim:
    """One extracted relationship, before or after verification."""

    subject: str                      # raw name as written by the extractor
    predicate: str
    object: str
    kind: LinkKind
    confidence: float
    citation: str                     # "<source_id>#<passage_id>"
    quote: str                        # must appear verbatim in the cited passage
    extractor: str = "unknown"
    date: str | None = None
    rationale: str | None = None      # required for Inferred links
    note: str | None = None

    # filled in by verification
    subject_id: str | None = None
    object_id: str | None = None
    status: Status | None = None
    gate_log: list[dict] = field(default_factory=list)
