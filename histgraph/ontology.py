"""The schema of the graph: which kinds of entity exist and how they may relate.

This is the single source of truth. Extraction prompts, the verification
gates, the store and the MCP server all read from here, so a predicate that is
not listed below can never enter the graph.
"""
from __future__ import annotations

from dataclasses import dataclass
from enum import Enum


class EntityType(str, Enum):
    RULER = "Ruler"
    DYNASTY = "Dynasty"
    STATE = "PrincelyState"          # princely / hill states (Mandi, Chamba, ...)
    POLITY = "Polity"                # empires and larger powers (Mughal empire, British India)
    PLACE = "Place"                  # towns, districts, valleys
    SITE = "ArchaeologicalSite"      # forts, temples, inscriptions in situ
    EVENT = "Event"                  # battles, raids, wars, earthquakes
    TREATY = "Treaty"
    FIGURE = "CulturalReligiousFigure"
    OFFICIAL = "BritishOfficial"
    TRAVELLER = "Traveller"          # explorers, pilgrims and merchants who left an account of a place
    DOCUMENT = "Document"            # copper plates, chronicles, gazetteers as objects


class LinkKind(str, Enum):
    """Whether the source states the relationship or we inferred it."""

    FACT = "Fact"          # the cited passage explicitly states it
    INFERRED = "Inferred"  # reasoned from the passage; the passage does not say it outright


class Status(str, Enum):
    PUBLISHED = "published"
    REVIEW_NEEDED = "review_needed"
    REJECTED = "rejected"


@dataclass(frozen=True)
class Predicate:
    name: str
    description: str
    subject: tuple[EntityType, ...]
    object: tuple[EntityType, ...]


T = EntityType
_ANY_POWER = (T.STATE, T.POLITY, T.DYNASTY, T.RULER)
_ANY_PLACE = (T.PLACE, T.SITE, T.STATE)

PREDICATES: dict[str, Predicate] = {
    p.name: p
    for p in [
        # The five relationships named in the blueprint
        Predicate("RULED_BY", "Territory or site was ruled or held by a ruler, dynasty or power.",
                  (T.STATE, T.PLACE, T.SITE, T.POLITY), (T.RULER, T.DYNASTY, T.POLITY)),
        Predicate("SIGNED_TREATY_WITH", "Party signed a treaty with another party.",
                  _ANY_POWER + (T.OFFICIAL,), _ANY_POWER + (T.OFFICIAL,)),
        Predicate("BATTLE_OCCURRED_AT", "A battle, raid or other event took place at a location.",
                  (T.EVENT,), _ANY_PLACE),
        Predicate("ANCESTOR_OF", "Ruler or dynasty is an ancestor of another ruler.",
                  (T.RULER, T.DYNASTY), (T.RULER,)),
        Predicate("VISITED_BY", "Place was visited by a person.",
                  _ANY_PLACE, (T.RULER, T.FIGURE, T.OFFICIAL, T.TRAVELLER)),
        # Supporting relationships needed to say what the sources actually say
        Predicate("FOUNDED_BY", "State, dynasty or place was founded by a person.",
                  (T.STATE, T.DYNASTY, T.PLACE, T.SITE), (T.RULER, T.FIGURE, T.OFFICIAL)),
        Predicate("PARTICIPANT_IN", "Person or power took part in an event.",
                  _ANY_POWER + (T.FIGURE, T.OFFICIAL), (T.EVENT,)),
        Predicate("LOCATED_IN", "Site or place lies within a larger place or state.",
                  (T.SITE, T.PLACE), _ANY_PLACE),
        Predicate("DAMAGED_BY", "Site or place was destroyed, plundered or damaged by an event.",
                  _ANY_PLACE, (T.EVENT,)),
        Predicate("TRIBUTARY_OF", "State paid tribute to, or was nominally subject to, a larger power.",
                  (T.STATE,), (T.POLITY, T.STATE)),
        Predicate("UNDER_INFLUENCE_OF", "State came under the political influence of a power.",
                  (T.STATE,), (T.POLITY,)),
        Predicate("SUCCEEDED_AS_RULER_OF", "Ruler succeeded to the throne of a state.",
                  (T.RULER,), (T.STATE,)),
        Predicate("MEMBER_OF_DYNASTY", "Ruler belongs to a dynasty.", (T.RULER,), (T.DYNASTY,)),
        Predicate("HEADQUARTERS_OF", "Place served as the administrative headquarters of a district or state.",
                  (T.PLACE,), (T.PLACE, T.STATE)),
        Predicate("RECORDED_IN", "History of an entity is recorded in a document.",
                  (T.STATE, T.DYNASTY, T.RULER, T.EVENT), (T.DOCUMENT,)),
        Predicate("CONSEQUENCE_OF", "Event happened as a result of another event.",
                  (T.EVENT,), (T.EVENT,)),
    ]
}


def check_triple(predicate: str, subject_type: EntityType, object_type: EntityType) -> str | None:
    """Return an error message if the triple breaks the schema, else None."""
    p = PREDICATES.get(predicate)
    if p is None:
        return f"unknown predicate {predicate!r}"
    if subject_type not in p.subject:
        return f"{predicate} cannot have a {subject_type.value} as subject"
    if object_type not in p.object:
        return f"{predicate} cannot have a {object_type.value} as object"
    return None


def describe() -> dict:
    """A JSON-friendly description of the ontology, used by the MCP server and docs."""
    return {
        "entity_types": [t.value for t in EntityType],
        "link_kinds": {k.value: k.__doc__ or "" for k in LinkKind},
        "statuses": [s.value for s in Status],
        "predicates": {
            p.name: {
                "description": p.description,
                "subject": [t.value for t in p.subject],
                "object": [t.value for t in p.object],
            }
            for p in PREDICATES.values()
        },
    }
