"""The "receipt" verification gates.

Every extracted claim passes through these gates in order. Each gate writes a
line to the claim's gate_log, so a reviewer (or an AI agent) can see exactly
why a claim was published, held for review, or rejected.

    1. schema     predicate exists; subject/object types fit it        -> fail: rejected
    2. citation   cited passage exists; quote is verbatim in it         -> fail: rejected
    3. entity     subject and object resolve in the master node list    -> fail: review_needed
                  (rejected outright if the source never names the entity)
    4. grounding  both entities are named in the cited source           -> fail: review_needed
    5. kind       Inferred links need a rationale and a human sign-off  -> review_needed
    6. confidence below the threshold                                   -> review_needed

Only a claim that clears every gate is published automatically, and it is
always a Fact. Nothing is ever upgraded from Inferred to Fact by the pipeline.
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from .models import Claim, Entity, Source
from .ontology import EntityType, LinkKind, Status, check_triple

# Entity types that are named by us, not by the text (e.g. "Capture of Kangra
# Fort (1009)"), so the grounding gate does not look for their name verbatim.
ABSTRACT_TYPES = {EntityType.EVENT, EntityType.DOCUMENT, EntityType.TREATY}


def normalize(text: str) -> str:
    """Casefold, strip diacritics and collapse whitespace and quote styles."""
    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"')
    text = re.sub(r"\s+", " ", text)
    return text.casefold().strip()


def _key(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", normalize(name)).strip()


class EntityIndex:
    """The master node list, indexed by id, name and alias."""

    def __init__(self, entities: list[Entity]):
        self.by_id = {e.id: e for e in entities}
        self._lookup: dict[str, str] = {}
        for e in entities:
            for label in [e.id, e.name, *e.aliases]:
                self._lookup.setdefault(_key(label), e.id)

    def resolve(self, name: str) -> Entity | None:
        eid = self._lookup.get(_key(name))
        return self.by_id.get(eid) if eid else None


@dataclass
class VerifyConfig:
    confidence_threshold: float = 0.75
    auto_publish_inferred: bool = False


def _log(claim: Claim, gate: str, ok: bool, detail: str) -> None:
    claim.gate_log.append({"gate": gate, "ok": ok, "detail": detail})


def _mentioned(entity: Entity, source: Source) -> bool:
    if entity.type in ABSTRACT_TYPES:
        return True
    haystack = _key(" ".join(p.text for p in source.passages))
    return any(f" {_key(label)} " in f" {haystack} " for label in [entity.name, *entity.aliases])


def verify_claim(claim: Claim, sources: dict[str, Source], index: EntityIndex,
                 config: VerifyConfig | None = None) -> Claim:
    config = config or VerifyConfig()
    claim.gate_log = []
    hold: list[str] = []

    subj = index.resolve(claim.subject)
    obj = index.resolve(claim.object)
    claim.subject_id = subj.id if subj else None
    claim.object_id = obj.id if obj else None

    # 1. schema
    if subj and obj:
        err = check_triple(claim.predicate, subj.type, obj.type)
    else:
        from .ontology import PREDICATES
        err = None if claim.predicate in PREDICATES else f"unknown predicate {claim.predicate!r}"
    _log(claim, "schema", err is None, err or f"{claim.predicate} fits the ontology")
    if err:
        claim.status = Status.REJECTED
        return claim

    # 2. citation
    source_id, _, passage_id = claim.citation.partition("#")
    source = sources.get(source_id)
    passage = source.passage(passage_id) if source else None
    if passage is None:
        _log(claim, "citation", False, f"no passage {claim.citation!r}")
        claim.status = Status.REJECTED
        return claim
    if not claim.quote.strip() or normalize(claim.quote) not in normalize(passage.text):
        _log(claim, "citation", False, f"quote is not verbatim in {claim.citation} (p. {passage.page})")
        claim.status = Status.REJECTED
        return claim
    _log(claim, "citation", True, f"quote found verbatim in {claim.citation} (p. {passage.page})")

    # 3. entity
    missing = [n for n, e in ((claim.subject, subj), (claim.object, obj)) if e is None]
    if missing:
        # A name the source never mentions is a hallucination, not a new entity.
        source_text = f" {_key(' '.join(p.text for p in source.passages))} "
        invented = [n for n in missing if f" {_key(n)} " not in source_text]
        if invented:
            _log(claim, "entity", False, f"not in master node list and not named in {source_id}: "
                 f"{', '.join(invented)}")
            claim.status = Status.REJECTED
            return claim
        _log(claim, "entity", False, f"not in master node list (new entity candidate): {', '.join(missing)}")
        hold.append("entity")
    else:
        _log(claim, "entity", True, f"{subj.id} -> {obj.id}")

    # 4. grounding
    if subj and obj:
        ungrounded = [e.name for e in (subj, obj) if not _mentioned(e, source)]
        if ungrounded:
            _log(claim, "grounding", False, f"not named in {source_id}: {', '.join(ungrounded)}")
            hold.append("grounding")
        else:
            _log(claim, "grounding", True, f"both entities named in {source_id}")

    # 5. kind
    if claim.kind is LinkKind.INFERRED:
        if not (claim.rationale or "").strip():
            _log(claim, "kind", False, "Inferred link has no rationale")
            hold.append("kind")
        elif not config.auto_publish_inferred:
            _log(claim, "kind", False, "Inferred link: needs human sign-off")
            hold.append("kind")
        else:
            _log(claim, "kind", True, "Inferred link with rationale")
    else:
        _log(claim, "kind", True, "Fact: quote states the relationship")

    # 6. confidence
    if claim.confidence < config.confidence_threshold:
        _log(claim, "confidence", False, f"{claim.confidence:.2f} < {config.confidence_threshold:.2f}")
        hold.append("confidence")
    else:
        _log(claim, "confidence", True, f"{claim.confidence:.2f} >= {config.confidence_threshold:.2f}")

    claim.status = Status.REVIEW_NEEDED if hold else Status.PUBLISHED
    return claim
