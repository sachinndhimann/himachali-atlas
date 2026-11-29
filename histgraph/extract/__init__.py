"""Extractors turn source passages into candidate claims.

An extractor's output is never trusted: every claim goes through
histgraph.verify before it can reach the graph.
"""
from .base import Extractor
from .curated import CuratedExtractor

__all__ = ["Extractor", "CuratedExtractor"]
