"""Fail if web/public/graph.json is not what `histgraph build --fresh` produces from the data files.

The committed graph.json is what the web atlas ships, so it must match the data. Timestamps are ignored because
they change on every build.
"""
import json
import sys
from pathlib import Path

VOLATILE = {"created_at", "updated_at"}


def strip(x):
    if isinstance(x, dict):
        return {k: strip(v) for k, v in x.items() if k not in VOLATILE}
    if isinstance(x, list):
        return [strip(v) for v in x]
    return x


committed = Path("web/public/graph.json")
built = Path("build/graph.json")
if strip(json.loads(committed.read_text())) != strip(json.loads(built.read_text())):
    sys.exit("web/public/graph.json is out of date. Run `histgraph build --fresh` and commit the result.")
print("graph.json matches the data files")
