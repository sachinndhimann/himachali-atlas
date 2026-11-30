import type { Claim, DisplayStatus, EntityType } from "./types";

export type Shape = "circle" | "square" | "diamond" | "hexagon";

export const TYPE_META: Record<EntityType, { label: string; plural: string; color: string; shape: Shape }> = {
  Ruler: { label: "Ruler", plural: "Rulers", color: "#C98A4B", shape: "circle" },
  Dynasty: { label: "Dynasty", plural: "Dynasties", color: "#D4A95E", shape: "hexagon" },
  PrincelyState: { label: "Princely state", plural: "Kingdoms & states", color: "#6E9C82", shape: "hexagon" },
  Polity: { label: "Empire or power", plural: "Empires & powers", color: "#9DB3BF", shape: "hexagon" },
  Place: { label: "Place", plural: "Historical places", color: "#C5D1D8", shape: "square" },
  ArchaeologicalSite: { label: "Site", plural: "Archaeological sites", color: "#E5DAC4", shape: "square" },
  Event: { label: "Event", plural: "Battles & events", color: "#C7654D", shape: "diamond" },
  Treaty: { label: "Treaty", plural: "Treaties", color: "#F2EBDD", shape: "diamond" },
  CulturalReligiousFigure: { label: "Cultural figure", plural: "Cultural figures", color: "#C99A9A", shape: "circle" },
  BritishOfficial: { label: "British official", plural: "British officials", color: "#B9BDB4", shape: "circle" },
  Traveller: { label: "Traveller", plural: "Travellers", color: "#D0B27A", shape: "circle" },
  Document: { label: "Document", plural: "Archives & documents", color: "#9AA3A0", shape: "square" },
};

export const STATUS_META: Record<DisplayStatus, { label: string; help: string; color: string; dash: number[] | null; width: number }> = {
  verified: { label: "Verified", help: "Source-backed and signed off by a reviewer.", color: "#7FB394", dash: null, width: 2 },
  linked: { label: "Source linked", help: "Passed every automatic check against its source; not yet signed off.", color: "#C5D1D8", dash: null, width: 1.25 },
  inferred: { label: "Inferred", help: "Reasoned from the source, not stated by it. The reason is shown.", color: "#C5D1D8", dash: [1.5, 3], width: 1.25 },
  review: { label: "Review needed", help: "Held by a check (low confidence, an inference or a new entity) until a person reviews it.", color: "#D9A066", dash: [5, 4], width: 1.25 },
  disputed: { label: "Disputed", help: "Sources disagree.", color: "#C7654D", dash: null, width: 2 },
};

export function displayStatus(c: Claim): DisplayStatus {
  if (c.status === "review_needed") return "review";
  if (c.kind === "Inferred") return "inferred";
  if (c.reviewer) return "verified";
  return "linked";
}

export const predicateLabel = (p: string) => p.toLowerCase().replaceAll("_", " ");

/** Best-effort year for placing a claim on the timeline. Returns null when undated. */
export function yearOf(date: string | null): { year: number; approx: boolean } | null {
  if (!date) return null;
  const iso = date.match(/^(\d{3,4})/);
  if (iso) return { year: Number(iso[1]), approx: false };
  const c = date.match(/(\d{1,2})(st|nd|rd|th) century/i);
  if (c) return { year: (Number(c[1]) - 1) * 100 + 50, approx: true };
  return null;
}

export const idOf = (end: unknown): string => (typeof end === "object" && end !== null ? (end as { id: string }).id : String(end));
