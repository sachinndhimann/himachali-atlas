import React, { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAtlas } from "../data";
import { TYPE_META, displayStatus, yearOf } from "../meta";
import GraphCanvas from "../components/GraphCanvas";
import LookSwitch from "../components/LookSwitch";
import SearchBox from "../components/SearchBox";
import Receipt, { StatusLegend } from "../components/Receipt";
import TimelineStrip from "../components/TimelineStrip";
import type { EntityType } from "../types";

const CATEGORIES: { label: string; types: EntityType[]; blurb: string }[] = [
  { label: "Kingdoms", types: ["PrincelyState", "Polity"], blurb: "Hill states and the powers around them" },
  { label: "Rulers", types: ["Ruler", "Dynasty"], blurb: "Rajas, founders and lines of descent" },
  { label: "Historical places", types: ["Place"], blurb: "Towns, districts and capitals" },
  { label: "Battles & events", types: ["Event"], blurb: "Sieges, raids, wars and earthquakes" },
  { label: "Treaties", types: ["Treaty"], blurb: "Agreements that redrew the hills" },
  { label: "Cultural figures", types: ["CulturalReligiousFigure"], blurb: "Saints, poets and patrons" },
  { label: "Archaeological sites", types: ["ArchaeologicalSite"], blurb: "Forts, temples and ruins" },
  { label: "Archives", types: ["Document"], blurb: "Copper plates and records" },
];

export default function Home() {
  const { graph, byId, claimsOf } = useAtlas();
  const nav = useNavigate();
  const published = graph.links.filter((l) => l.status === "published");
  const featuredId = "chamba-state";
  const featured = byId[featuredId];
  const featuredReceipts = claimsOf(featuredId).filter((c) => c.status === "published" && c.kind === "Fact").slice(0, 3);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    graph.nodes.forEach((n) => (c[n.type] = (c[n.type] ?? 0) + 1));
    return c;
  }, [graph]);
  const reviewCount = graph.links.filter((l) => displayStatus(l) === "review").length;
  const dated = graph.links.filter((l) => yearOf(l.date));

  return (
    <>
      <section className="hero">
        <div className="hero-contours" aria-hidden="true" />
        <div className="container hero-inner">
          <div className="hero-copy">
            <p className="eyebrow light">The Himalayan Historical Atlas</p>
            <h1>Discover the stories <em>hidden in the mountains.</em></h1>
            <p className="hero-sub">
              Explore centuries of kingdoms, rulers, battles, temples, treaties and cultural movements through a
              connected, evidence-based historical atlas of Himachal Pradesh.
            </p>
            <div className="hero-ctas">
              <Link className="btn btn-primary" to="/timeline">Explore History</Link>
              <Link className="btn btn-ghost" to="/explore">Explore the Graph</Link>
            </div>
          </div>
          <div className="hero-graph" aria-label="A live view of the knowledge graph">
            <GraphCanvas nodes={graph.nodes} links={published} showLabels="all" interactive={false} />
            <div className="hero-look"><LookSwitch /></div>
            <p className="hero-graph-note">{graph.nodes.length} entities · {published.length} sourced links</p>
          </div>
        </div>
      </section>

      <section className="search-band">
        <div className="container">
          <div className="search-card card">
            <SearchBox />
            <p className="muted small">Every result shows how many sourced links it has. Try “Kangra”, “Marut” or “Mogul”.</p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <h2>Explore by category</h2>
            <p>Every entity in the atlas is attested by a passage in a named source.</p>
          </div>
          <div className="category-grid">
            {CATEGORIES.map((c) => {
              const n = c.types.reduce((s, t) => s + (counts[t] ?? 0), 0);
              const example = graph.nodes.find((x) => c.types.includes(x.type));
              const meta = TYPE_META[c.types[0]];
              return (
                <button key={c.label} className="category-tile card" disabled={n === 0}
                        onClick={() => nav(`/explore?types=${c.types.join(",")}`)}>
                  <svg width="28" height="28" viewBox="-14 -14 28 28" aria-hidden="true">
                    {meta.shape === "circle" && <circle r="9" fill={meta.color} />}
                    {meta.shape === "square" && <rect x="-8" y="-8" width="16" height="16" rx="3" fill={meta.color} />}
                    {meta.shape === "diamond" && <path d="M0-11 11 0 0 11-11 0z" fill={meta.color} />}
                    {meta.shape === "hexagon" && <path d="M0-10 9-5 9 5 0 10-9 5-9-5z" fill={meta.color} />}
                  </svg>
                  <span className="cat-name">{c.label}</span>
                  <span className="cat-blurb">{c.blurb}</span>
                  <span className="cat-count">{n ? `${n} in the atlas${example ? ` · e.g. ${example.name}` : ""}` : "Awaiting sources"}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="shawl" aria-hidden="true" />

      <section className="section">
        <div className="container">
          <div className="section-head">
            <h2>A thousand years, one line</h2>
            <Link to="/timeline">Open the timeline →</Link>
          </div>
          <TimelineStrip claims={dated} compact />
        </div>
      </section>

      <section className="section section-surface">
        <div className="container preview-grid">
          <div>
            <p className="eyebrow">Knowledge graph</p>
            <h2>Every line has a receipt</h2>
            <p className="lede">
              Pick any connection and the atlas shows the page and the exact words it came from. Here are three of the
              links around {featured?.name}.
            </p>
            <div className="stack">
              {featuredReceipts.map((c) => <Receipt key={c.id} claim={c} />)}
            </div>
            <Link className="btn btn-brand" to={`/explore?focus=${featuredId}`}>Explore {featured?.name} in the graph</Link>
          </div>
          <div className="graph-frame">
            <GraphCanvas nodes={graph.nodes} links={published} selectedId={featuredId} showLabels="focus" interactive={false} autoFit={false} />
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container preview-grid">
          <div className="map-placeholder card" role="img" aria-label="Map preview, coming soon">
            <svg viewBox="0 0 320 220" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <path key={i} d={`M${10 + i * 6} ${200 - i * 18} C ${90 + i * 10} ${120 - i * 14}, ${170 - i * 6} ${190 - i * 20}, ${310 - i * 8} ${70 + i * 8}`}
                      fill="none" stroke="var(--brand-2)" strokeOpacity={0.25 + i * 0.08} strokeWidth="1" />
              ))}
            </svg>
          </div>
          <div>
            <p className="eyebrow">Historical map</p>
            <h2>Explore Himachal geographically</h2>
            <p className="lede">
              The map arrives once each place carries sourced coordinates. We will not draw a border or pin a site the
              sources do not support; reconstructed areas will be hatched and labelled as approximate.
            </p>
          </div>
        </div>
      </section>

      <section className="section section-brand">
        <div className="container method">
          <div>
            <p className="eyebrow light">How we verify</p>
            <h2>Every connection tells a story. Every story has a source.</h2>
            <p className="lede light">
              Claims are pulled from historical texts by people or by AI, then checked against the page before anything
              is published. {reviewCount} claims are waiting for a reviewer right now.
            </p>
            <Link className="btn btn-primary" to="/methodology">Read the methodology</Link>
          </div>
          <ol className="method-steps">
            <li><b>Extract.</b> A historian or an AI model proposes a relationship from a passage.</li>
            <li><b>Cite.</b> It must quote the passage word for word, with page and paragraph.</li>
            <li><b>Check.</b> The quote, the relationship type and both entities are verified automatically.</li>
            <li><b>Flag.</b> Inferences and low-confidence claims are held, never published as fact.</li>
            <li><b>Review.</b> A person signs off, and the Ledger records who and when.</li>
          </ol>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head"><h2>Reading the status of a claim</h2></div>
          <StatusLegend />
        </div>
      </section>
    </>
  );
}
