"""Stable claim keys."""
from __future__ import annotations

import hashlib


def claim_key(c: dict) -> str:
    """Stable id of a claim: same entities, predicate, source passage and quote give the same key.

    Unlike the database id, it does not change when the graph is rebuilt from scratch.
    """
    raw = "|".join(str(c.get(k) or "") for k in
                   ("subject_id", "predicate", "object_id", "source_id", "passage_id", "quote"))
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:12]
