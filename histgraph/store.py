"""Embedded graph store on SQLite.

Nodes are entities; edges are verified claims. Every edge row carries its
source, passage, page and verbatim quote, so a query result can always be
traced back to the page it came from. `export_cypher` writes the same graph as
Neo4j Cypher for anyone who wants a full graph database.
"""
from __future__ import annotations

import json
import sqlite3
from collections import deque
from datetime import datetime, timezone
from pathlib import Path

from .keys import claim_key
from .models import Claim, Entity, Source
from .ontology import Status

SCHEMA = """
CREATE TABLE IF NOT EXISTS sources (
    id TEXT PRIMARY KEY, title TEXT, work TEXT, volume TEXT, year INTEGER,
    kind TEXT, license TEXT, url TEXT, notes TEXT
);
CREATE TABLE IF NOT EXISTS passages (
    source_id TEXT REFERENCES sources(id), id TEXT, page TEXT, text TEXT,
    PRIMARY KEY (source_id, id)
);
CREATE TABLE IF NOT EXISTS entities (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL,
    aliases TEXT NOT NULL DEFAULT '[]', evidence TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS claims (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subject TEXT, predicate TEXT, object TEXT,
    subject_id TEXT REFERENCES entities(id), object_id TEXT REFERENCES entities(id),
    kind TEXT NOT NULL, status TEXT NOT NULL, confidence REAL NOT NULL,
    source_id TEXT, passage_id TEXT, quote TEXT NOT NULL,
    date TEXT, rationale TEXT, note TEXT, extractor TEXT,
    gate_log TEXT NOT NULL, reviewer TEXT, review_note TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    UNIQUE (subject, predicate, object, source_id, passage_id, quote)
);
CREATE INDEX IF NOT EXISTS claims_subject ON claims(subject_id);
CREATE INDEX IF NOT EXISTS claims_object ON claims(object_id);
CREATE INDEX IF NOT EXISTS claims_status ON claims(status);
CREATE TABLE IF NOT EXISTS places (id TEXT PRIMARY KEY, data TEXT NOT NULL);
"""


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class GraphStore:
    def __init__(self, path: str | Path = ":memory:"):
        self.db = sqlite3.connect(str(path), check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript(SCHEMA)

    # ---------- writes ----------
    def upsert_source(self, s: Source) -> None:
        self.db.execute(
            "INSERT OR REPLACE INTO sources VALUES (?,?,?,?,?,?,?,?,?)",
            (s.id, s.title, s.work, s.volume, s.year, s.kind, s.license, s.url, s.notes))
        for p in s.passages:
            self.db.execute("INSERT OR REPLACE INTO passages VALUES (?,?,?,?)",
                            (s.id, p.id, p.page, p.text))
        self.db.commit()

    def set_places(self, places: list[dict]) -> None:
        self.db.execute("DELETE FROM places")
        self.db.executemany("INSERT INTO places VALUES (?,?)",
                            [(p["id"], json.dumps(p, ensure_ascii=False)) for p in places])
        self.db.commit()

    def places(self) -> list[dict]:
        return [json.loads(r["data"]) for r in self.db.execute("SELECT data FROM places ORDER BY id")]

    def upsert_entity(self, e: Entity) -> None:
        self.db.execute("INSERT OR REPLACE INTO entities VALUES (?,?,?,?,?)",
                        (e.id, e.name, e.type.value, json.dumps(e.aliases), e.evidence))
        self.db.commit()

    def add_claim(self, c: Claim) -> int:
        source_id, _, passage_id = c.citation.partition("#")
        now = _now()
        cur = self.db.execute(
            """INSERT INTO claims (subject, predicate, object, subject_id, object_id, kind, status,
                   confidence, source_id, passage_id, quote, date, rationale, note, extractor,
                   gate_log, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
               ON CONFLICT (subject, predicate, object, source_id, passage_id, quote) DO UPDATE SET
                   subject_id=excluded.subject_id, object_id=excluded.object_id, kind=excluded.kind,
                   confidence=excluded.confidence, date=excluded.date, rationale=excluded.rationale,
                   note=excluded.note, extractor=excluded.extractor, gate_log=excluded.gate_log,
                   status=CASE WHEN claims.reviewer IS NOT NULL THEN claims.status ELSE excluded.status END,
                   updated_at=excluded.updated_at""",
            (c.subject, c.predicate, c.object, c.subject_id, c.object_id, c.kind.value,
             c.status.value, c.confidence, source_id, passage_id, c.quote, c.date, c.rationale,
             c.note, c.extractor, json.dumps(c.gate_log), now, now))
        self.db.commit()
        row = self.db.execute(
            "SELECT id FROM claims WHERE subject=? AND predicate=? AND object=? AND source_id=? "
            "AND passage_id=? AND quote=?",
            (c.subject, c.predicate, c.object, source_id, passage_id, c.quote)).fetchone()
        return row["id"] if row else cur.lastrowid

    def review(self, claim_id: int, approve: bool, reviewer: str, note: str = "") -> dict:
        row = self.db.execute("SELECT * FROM claims WHERE id=?", (claim_id,)).fetchone()
        if row is None:
            raise KeyError(f"no claim {claim_id}")
        if approve and (row["subject_id"] is None or row["object_id"] is None):
            raise ValueError("cannot publish a claim whose entities are not in the master node list; "
                             "add the entity to data/entities.yaml with its evidence first")
        if row["status"] == Status.REJECTED.value and approve:
            raise ValueError("rejected claims failed the schema or citation gate and cannot be approved")
        status = Status.PUBLISHED if approve else Status.REJECTED
        self.db.execute("UPDATE claims SET status=?, reviewer=?, review_note=?, updated_at=? WHERE id=?",
                        (status.value, reviewer, note, _now(), claim_id))
        self.db.commit()
        return self.claim(claim_id)

    # ---------- reads ----------
    def entity(self, entity_id: str) -> dict | None:
        row = self.db.execute("SELECT * FROM entities WHERE id=?", (entity_id,)).fetchone()
        return self._entity(row) if row else None

    def search_entities(self, query: str, limit: int = 10) -> list[dict]:
        q = f"%{query.casefold()}%"
        rows = self.db.execute(
            "SELECT * FROM entities WHERE lower(name) LIKE ? OR lower(aliases) LIKE ? OR id LIKE ? "
            "ORDER BY name LIMIT ?", (q, q, q, limit)).fetchall()
        return [self._entity(r) for r in rows]

    def claim(self, claim_id: int) -> dict:
        row = self.db.execute(f"{self._CLAIM_SELECT} WHERE c.id=?", (claim_id,)).fetchone()
        return self._claim(row)

    def claims(self, statuses: tuple[str, ...] = (Status.PUBLISHED.value,),
               kinds: tuple[str, ...] = ("Fact", "Inferred"), entity_id: str | None = None,
               predicate: str | None = None) -> list[dict]:
        sql = f"{self._CLAIM_SELECT} WHERE c.status IN ({','.join('?' * len(statuses))}) " \
              f"AND c.kind IN ({','.join('?' * len(kinds))})"
        args: list = [*statuses, *kinds]
        if entity_id:
            sql += " AND (c.subject_id=? OR c.object_id=?)"
            args += [entity_id, entity_id]
        if predicate:
            sql += " AND c.predicate=?"
            args.append(predicate)
        return [self._claim(r) for r in self.db.execute(sql + " ORDER BY c.id", args).fetchall()]

    def review_queue(self) -> list[dict]:
        return self.claims(statuses=(Status.REVIEW_NEEDED.value,))

    def find_path(self, start: str, goal: str, include_inferred: bool = False, max_depth: int = 6) -> list[dict] | None:
        kinds = ("Fact", "Inferred") if include_inferred else ("Fact",)
        edges = self.claims(kinds=kinds)
        adj: dict[str, list[dict]] = {}
        for e in edges:
            adj.setdefault(e["subject_id"], []).append(e)
            adj.setdefault(e["object_id"], []).append(e)
        prev: dict[str, tuple[str, dict] | None] = {start: None}
        queue = deque([(start, 0)])
        while queue:
            node, depth = queue.popleft()
            if node == goal:
                path = []
                while prev[node] is not None:
                    node, edge = prev[node]
                    path.append(edge)
                return list(reversed(path))
            if depth >= max_depth:
                continue
            for e in adj.get(node, []):
                nxt = e["object_id"] if e["subject_id"] == node else e["subject_id"]
                if nxt not in prev:
                    prev[nxt] = (node, e)
                    queue.append((nxt, depth + 1))
        return None

    def stats(self) -> dict:
        out = {"entities": self.db.execute("SELECT count(*) FROM entities").fetchone()[0],
               "sources": self.db.execute("SELECT count(*) FROM sources").fetchone()[0]}
        for r in self.db.execute("SELECT status, kind, count(*) n FROM claims GROUP BY status, kind"):
            out[f"{r['status']}:{r['kind']}"] = r["n"]
        return out

    # ---------- export ----------
    def export_graph(self, include_review: bool = True) -> dict:
        statuses = (Status.PUBLISHED.value, Status.REVIEW_NEEDED.value) if include_review \
            else (Status.PUBLISHED.value,)
        links = [c for c in self.claims(statuses=statuses) if c["subject_id"] and c["object_id"]]
        nodes = [self._entity(r) for r in self.db.execute("SELECT * FROM entities ORDER BY id")]
        for n in nodes:
            n["evidence_citation"] = self._cite_ref(n["evidence"])
        sources = []
        for r in self.db.execute("SELECT * FROM sources ORDER BY year, id"):
            src = dict(r)
            src["passages"] = [dict(p) for p in self.db.execute(
                "SELECT id, page, text FROM passages WHERE source_id=? ORDER BY id", (r["id"],))]
            sources.append(src)
        return {"nodes": nodes, "sources": sources, "places": self.places(), "links": [
            {**{k: v for k, v in c.items() if k != "passage_text"},
             "source": c["subject_id"], "target": c["object_id"]} for c in links]}

    def export_cypher(self) -> str:
        def lit(v) -> str:
            return json.dumps(v, ensure_ascii=False) if v is not None else "null"
        lines = ["// Generated by histgraph. Load with: cypher-shell -f graph.cypher",
                 "CREATE CONSTRAINT entity_id IF NOT EXISTS FOR (n:Entity) REQUIRE n.id IS UNIQUE;"]
        for n in self.db.execute("SELECT * FROM entities ORDER BY id"):
            lines.append(f"MERGE (n:Entity:{n['type']} {{id: {lit(n['id'])}}}) SET n.name = {lit(n['name'])}, "
                         f"n.aliases = {n['aliases']}, n.evidence = {lit(n['evidence'])};")
        for c in self.claims(statuses=(Status.PUBLISHED.value, Status.REVIEW_NEEDED.value)):
            if not (c["subject_id"] and c["object_id"]):
                continue
            props = {k: c[k] for k in ("kind", "status", "confidence", "quote", "date", "rationale",
                                        "source_id", "passage_id", "page", "citation")}
            body = ", ".join(f"{k}: {lit(v)}" for k, v in props.items())
            lines.append(f"MATCH (a:Entity {{id: {lit(c['subject_id'])}}}), (b:Entity {{id: {lit(c['object_id'])}}}) "
                         f"MERGE (a)-[r:{c['predicate']} {{claim_id: {c['id']}}}]->(b) SET r += {{{body}}};")
        return "\n".join(lines) + "\n"

    # ---------- helpers ----------
    _CLAIM_SELECT = ("SELECT c.*, p.page, p.text AS passage_text, s.title AS source_title, s.work, s.volume, "
                     "s.year, s.url, s.kind AS source_kind FROM claims c "
                     "LEFT JOIN passages p ON p.source_id=c.source_id AND p.id=c.passage_id "
                     "LEFT JOIN sources s ON s.id=c.source_id")

    @staticmethod
    def _entity(row) -> dict:
        d = dict(row)
        d["aliases"] = json.loads(d["aliases"])
        return d

    @staticmethod
    def _format_cite(work, volume, year, title, page, pid) -> str:
        vol = f", vol. {volume}" if volume else ""
        return f"{work}{vol} ({year}), “{title}”, p. {page}, passage {pid}"

    def _cite_ref(self, ref: str) -> str | None:
        sid, _, pid = ref.partition("#")
        r = self.db.execute("SELECT s.*, p.page FROM sources s JOIN passages p ON p.source_id=s.id "
                            "WHERE s.id=? AND p.id=?", (sid, pid)).fetchone()
        return self._format_cite(r["work"], r["volume"], r["year"], r["title"], r["page"], pid) if r else None

    def _claim(self, row) -> dict:
        d = dict(row)
        d["gate_log"] = json.loads(d["gate_log"])
        d["citation"] = self._format_cite(d["work"], d["volume"], d["year"], d["source_title"],
                                          d["page"], d["passage_id"]) if d.get("work") else None
        d["citation_ref"] = f"{d['source_id']}#{d['passage_id']}"
        d["key"] = claim_key(d)
        return d
