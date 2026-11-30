export type EntityType =
  | "Ruler" | "Dynasty" | "PrincelyState" | "Polity" | "Place" | "ArchaeologicalSite"
  | "Event" | "Treaty" | "CulturalReligiousFigure" | "BritishOfficial" | "Traveller" | "Document";

export interface GateResult { gate: string; ok: boolean; detail: string }

export interface Entity {
  id: string;
  name: string;
  type: EntityType;
  aliases: string[];
  evidence: string;
  evidence_citation: string | null;
  // added by the force layout
  x?: number; y?: number; z?: number;
}

export interface Claim {
  id: number;
  /** Stable across rebuilds; what a review decision is saved against. */
  key: string;
  subject: string;
  predicate: string;
  object: string;
  subject_id: string;
  object_id: string;
  kind: "Fact" | "Inferred";
  status: "published" | "review_needed" | "rejected";
  confidence: number;
  source_id: string;
  passage_id: string;
  page: string;
  quote: string;
  date: string | null;
  rationale: string | null;
  extractor: string;
  gate_log: GateResult[];
  reviewer: string | null;
  review_note: string | null;
  updated_at: string;
  source_title: string;
  work: string;
  volume: string;
  year: number;
  url: string;
  source_kind: string;
  citation: string;
  citation_ref: string;
  // force-graph link ends (ids, or node objects once laid out)
  source: string | Entity;
  target: string | Entity;
}

export interface Passage { id: string; page: string; text: string }
export interface Source {
  id: string; title: string; work: string; volume: string; year: number; kind: string;
  license: string; url: string; notes: string; passages: Passage[];
}

export interface Place {
  id: string;
  name: string;
  entity: string | null;
  kind: "point" | "box";
  lat?: number; lon?: number;
  /** [south, west, north, east] for a box */
  bbox?: [number, number, number, number];
  status: "published" | "review_needed";
  source_id: string; passage_id: string; page: string | null;
  quote: string; citation: string | null; source_title: string | null; url: string | null;
  note: string;
  gate_log: GateResult[];
}

export interface Graph { nodes: Entity[]; links: Claim[]; sources: Source[]; places?: Place[] }

export type DisplayStatus = "verified" | "linked" | "inferred" | "review" | "disputed";
