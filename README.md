# Himachali Atlas

**The Himalayan Historical Atlas.** Every connection tells a story. Every story has a source.

An evidence-backed knowledge graph of the history of Himachal Pradesh, with a web atlas on top and an MCP
server so AI agents can query it and cite their sources. Every relationship in the graph carries the source,
page, passage and the exact words it rests on. Nothing is published as fact unless the source states it.

This is an MVP. The sample data is deliberately small and fully sourced.

```
data/            sources (verbatim passages), master entity list, extracted claims
histgraph/       Python engine: ontology, extraction, verification gates, graph store, MCP server, CLI
web/             React + TypeScript atlas (home, graph, profiles, timeline, ledger, archive, Historian)
tests/           pytest suite for the pipeline and the MCP server
```

## Quick start

```bash
pip install -e ".[dev]"            # add ",llm" for the Claude extractor
histgraph build --fresh            # extract -> verify -> load; writes build/ and web/public/graph.json
pytest -q

cd web && npm install && npm run dev   # open http://localhost:5173
```

## How a claim gets in: the receipt pipeline

1. **Extract.** A historian (`data/claims/*.yaml`) or Claude (`histgraph build --llm`) proposes a relationship
   from a passage, with a verbatim quote, a confidence score, and `kind: Fact` or `kind: Inferred`.
2. **Verify.** `histgraph/verify.py` runs six gates and logs each result on the claim:

| Gate | Checks | On failure |
| --- | --- | --- |
| schema | predicate exists and fits both entity types | rejected |
| citation | passage exists; quote is verbatim in it | rejected |
| entity | both entities are in the master list (`data/entities.yaml`) | review_needed, or rejected if the source never names it |
| grounding | both entities are named in the cited source | review_needed |
| kind | Inferred links need a rationale and human sign-off | review_needed |
| confidence | at least 0.75 (`--threshold`) | review_needed |

3. **Review.** In the atlas, open `/#/review`: each held claim shows the passage with the quote highlighted, the gate that
   held it and the rationale. Choose approve or reject, then download `decisions.json` and run
   `histgraph review apply decisions.json`. Or use the terminal: `histgraph review list`, then
   `histgraph review approve <id> --note "..."` or `reject`. Decisions are saved in `data/reviews.yaml` against a stable
   claim key and re-applied on every build; a claim that fails a hard gate can never be approved this way.
   Approving an Inferred link publishes it but it stays Inferred.

The sample run gives 70 published claims, 14 held for review, and 3 rejected test claims that prove the gates work
(a misquote, a schema violation, and an invented ruler).

## Data sources in this MVP

Three public-domain entries from the *Encyclopædia Britannica*, 11th edition (1911): "Kangra" (vol. 15, pp. 652-653),
"Mandi" (vol. 17, p. 564) and "Chamba" (vol. 5, p. 813), transcribed from Wikisource. Those entries cite the
*Kangra District Gazetteer* (1906) and the *Mandi State Gazetteer* (1908), which are still to be added.

Excerpts from the *Gazetteer of the Kangra District, Part I: Kangra Proper* (Punjab Government, 1883-4), Chapter II, pp. 35-37, 39, 40, 44 and 46,
taken from the Digital Library of India scan on the Internet Archive. The text is machine OCR kept as it reads, so quotes
avoid damaged words. It covers Sansar Chand, the Sikh and Gurkha fight over Kangra in 1809, and Rihlu. Claims are in
`data/claims/kangra-gazetteer.yaml`.

Excerpts from the *Punjab States Gazetteers, Vol. XII-A: Mandi State* (1920), pp. 30, 37, 39, 40, 45, 50, 52 and 54 (Narayan Sen, Shyam Sen, Gaur Sen, Sidh Sen, Guru Gobind Singh's visit, the Mughal and Sikh
links), from the same scan source. Claims are in `data/claims/mandi-gazetteer.yaml`.
Simla District claims (Simla District Gazetteer 1904 and Imperial Gazetteer vol. XXII) are in `data/claims/simla-gazetteer.yaml`.

To add a source, drop a JSON file in `data/sources/` (see the existing ones: one object per passage with its page),
add any new entities to `data/entities.yaml` with the passage that attests them, and add claims.

## MCP server

```bash
histgraph --db build/graph.db mcp
```

Claude Desktop / Claude Code config:

```json
{ "mcpServers": { "himachali-atlas": { "command": "histgraph", "args": ["--db", "/abs/path/build/graph.db", "mcp"] } } }
```

Tools: `search_entities`, `get_relationships`, `find_connection`, `get_source_passage`, `review_queue`, `ontology`.
Every relationship returned includes `citation`, `quote`, `kind` and `status`, and the server instructions tell the
agent to cite them, label inferences, and say so when the graph has no answer.

## Neo4j

`build/graph.cypher` is regenerated on every build. Load it with `cypher-shell -f build/graph.cypher`.

## Web atlas

`web/` is a static Vite + React + TypeScript app that reads `web/public/graph.json`. `npm run build` produces
`web/dist/`, which can be hosted anywhere (GitHub Pages works; routes use the URL hash).

Design system: parchment and pine-forest palette, Cormorant Garamond for headings, Inter for UI, tokens in
`web/src/theme.css`. The graph is 2D by default with an optional 3D view. The full UI/UX blueprint lives in the
project's design doc.

## Deploying on Vercel

`vercel.json` deploys the atlas as one Vercel project with a single public service, `web` (the Vite app in `web/`), served at `/`.
The Python engine is a build-time and command-line tool (`histgraph build` writes `web/public/graph.json`, which is committed), and the MCP
server talks over stdio, so neither runs as a Vercel service. Nothing calls another service, so there are no bindings.

## Ontology

Entity types: Ruler, Dynasty, PrincelyState, Polity, Place, ArchaeologicalSite, Event, Treaty,
CulturalReligiousFigure, BritishOfficial, Traveller, Document. Relationship types (see `histgraph/ontology.py`): RULED_BY,
SIGNED_TREATY_WITH, BATTLE_OCCURRED_AT, ANCESTOR_OF, VISITED_BY, FOUNDED_BY, PARTICIPANT_IN, LOCATED_IN, DAMAGED_BY,
TRIBUTARY_OF, UNDER_INFLUENCE_OF, SUCCEEDED_AS_RULER_OF, MEMBER_OF_DYNASTY, HEADQUARTERS_OF, RECORDED_IN,
CONSEQUENCE_OF.

## Not built yet

Map (waits for sourced coordinates), OCR ingestion of scanned gazetteers, page images, accounts, the admin review UI
in the browser, the AI Historian endpoint, disputed-claim handling, and everything in the monetization roadmap.

## Accounts (free tier)

The evidence, graph, map and the graph.json download stay public with no sign-in. Signing in with
Google adds a private "My atlas": saved people, places, sources and claims with your own notes.
The accounts service is `api/` (FastAPI, deployed as a second Vercel service at `/api`). It is off
until `GOOGLE_CLIENT_ID`, `SESSION_SECRET` and `DATABASE_URL` are set; see `api/.env.example`. Where it
is off, the atlas works exactly as before and the sign-in button does not appear.
