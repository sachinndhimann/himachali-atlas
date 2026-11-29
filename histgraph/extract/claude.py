"""LLM extractor using Claude with structured outputs.

Claude reads one passage at a time and returns candidate relationships, each
with the verbatim quote that supports it. Claude is told to prefer an
Inferred link over a Fact whenever the passage does not say the relationship
outright. The verification gates then check every quote against the passage,
so a hallucinated quote is rejected rather than published.

Requires ANTHROPIC_API_KEY (or another credential the Anthropic SDK can find).
"""
from __future__ import annotations

import json
from typing import Literal

from pydantic import BaseModel, Field

from ..models import Claim, Entity, Source
from ..ontology import PREDICATES, EntityType, LinkKind

DEFAULT_MODEL = "claude-opus-5-5"

SYSTEM = """You are a Historian-Engineer building a knowledge graph of the history of Himachal Pradesh.
Your job is to map history without ever inventing it.

Rules:
- Extract only relationships between entities that the passage mentions.
- Every claim needs a `quote`: an exact, contiguous, character-for-character span copied from the passage that supports it. Never paraphrase the quote. If you cannot quote it, do not claim it.
- kind = "Fact" only when the quote states the relationship explicitly.
- kind = "Inferred" when you are reasoning beyond what the quote literally says (for example, inferring descent from a succession, or rule from "had a stronghold here"). Inferred claims must include a `rationale` saying what is assumed.
- `confidence` (0-1) is how sure you are the claim is a correct reading of this passage, not how sure you are of the history.
- Use only these predicates: {predicates}
- Use entity names from the master list where they fit. If the passage names an entity that is not in the list, use its name as written; it will be held for human review.
- Do not use outside knowledge to add dates, names or relationships that the passage does not contain.
"""


class _ExtractedClaim(BaseModel):
    subject: str
    predicate: str
    object: str
    kind: Literal["Fact", "Inferred"]
    confidence: float = Field(ge=0, le=1)
    quote: str
    date: str | None = None
    rationale: str | None = None


class _Extraction(BaseModel):
    claims: list[_ExtractedClaim]


class ClaudeExtractor:
    def __init__(self, model: str = DEFAULT_MODEL, effort: str = "high", client=None):
        import anthropic  # imported lazily so the rest of the package works without it

        self.client = client or anthropic.Anthropic()
        self.model = model
        self.effort = effort
        self.name = f"claude:{model}"

    def _system(self) -> str:
        preds = "; ".join(f"{p.name} ({p.description} Subject: {'/'.join(t.value for t in p.subject)}; "
                          f"object: {'/'.join(t.value for t in p.object)})" for p in PREDICATES.values())
        return SYSTEM.format(predicates=preds)

    def extract(self, source: Source, entities: list[Entity]) -> list[Claim]:
        master = [{"name": e.name, "type": e.type.value, "aliases": e.aliases} for e in entities]
        out: list[Claim] = []
        for passage in source.passages:
            prompt = (
                f"Entity types: {', '.join(t.value for t in EntityType)}\n\n"
                f"<master_entity_list>\n{json.dumps(master, ensure_ascii=False)}\n</master_entity_list>\n\n"
                f"<passage source=\"{source.work}, vol. {source.volume} ({source.year}), '{source.title}'\" "
                f"page=\"{passage.page}\" id=\"{passage.ref}\">\n{passage.text}\n</passage>\n\n"
                "Extract the relationships this passage supports."
            )
            response = self.client.beta.messages.parse(
                model=self.model,
                max_tokens=16000,
                system=self._system(),
                messages=[{"role": "user", "content": prompt}],
                output_format=_Extraction,
                output_config={"effort": self.effort},
                # Route to another model if the request is declined by a safety classifier.
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
            if response.stop_reason == "refusal" or response.parsed_output is None:
                continue
            for c in response.parsed_output.claims:
                out.append(Claim(
                    subject=c.subject, predicate=c.predicate, object=c.object,
                    kind=LinkKind(c.kind), confidence=c.confidence, citation=passage.ref,
                    quote=c.quote, extractor=self.name, date=c.date, rationale=c.rationale,
                ))
        return out
