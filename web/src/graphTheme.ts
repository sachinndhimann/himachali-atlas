import { useSyncExternalStore } from "react";
import { TYPE_META, STATUS_META } from "./meta";
import type { DisplayStatus, EntityType } from "./types";

export type GraphThemeId = "pahari" | "parchment" | "night";

export interface GraphTheme {
  id: GraphThemeId;
  label: string;
  blurb: string;
  /** "glow" is the original night-sky look; "seal" is flat, outlined, painted shapes with no bloom. */
  nodeStyle: "glow" | "seal";
  background3d: string;
  hub: string;
  hubLabel: string;
  nodeLabel: string;
  /** Halo behind labels so they stay legible over links. */
  halo: string;
  /** Outline and inner ring of seal-style nodes. */
  ink: string;
  highlight: string;
  linkDim: string;
  linkBoost: number;
  link: Record<DisplayStatus, string>;
  status: Record<DisplayStatus, string>;
  type: Record<EntityType, string>;
  tagBg: string;
}

const typeNight = Object.fromEntries(Object.entries(TYPE_META).map(([k, v]) => [k, v.color])) as Record<EntityType, string>;
const statusNight = Object.fromEntries(Object.entries(STATUS_META).map(([k, v]) => [k, v.color])) as Record<DisplayStatus, string>;

export const THEMES: Record<GraphThemeId, GraphTheme> = {
  // Deep lapis ground, gold leaf hubs, vermilion and malachite accents, fine cream ink strokes.
  pahari: {
    id: "pahari", label: "Pahari", nodeStyle: "seal",
    blurb: "Lapis ground, gold leaf and vermilion, after Pahari miniature painting",
    background3d: "#131a3b",
    hub: "#E0B65C", hubLabel: "#F3DFA6", nodeLabel: "rgba(244,236,214,0.94)", halo: "rgba(14,19,48,0.95)",
    ink: "#0E1330", highlight: "#F3DFA6", linkDim: "rgba(236,224,196,0.06)", linkBoost: 0.9,
    link: {
      verified: "rgba(143,206,170,0.62)", linked: "rgba(236,224,196,0.34)", inferred: "rgba(236,224,196,0.5)",
      review: "rgba(230,166,96,0.68)", disputed: "rgba(236,96,70,0.72)",
    },
    status: { verified: "#8FCEAA", linked: "#E4D8B8", inferred: "#E4D8B8", review: "#E6A660", disputed: "#EC6046" },
    type: {
      Ruler: "#DE6A45", Dynasty: "#E0B65C", PrincelyState: "#4FA08C", Polity: "#7C9EDB", Place: "#EADFC2",
      ArchaeologicalSite: "#C9A36B", Event: "#E2553E", Treaty: "#F4ECD6", CulturalReligiousFigure: "#D98BA0",
      BritishOfficial: "#A8B2C8", Traveller: "#D2A85C", Document: "#8E9AC4",
    },
    tagBg: "rgba(19,26,59,0.82)",
  },
  // Aged paper, ink strokes, mineral pigments: the same palette read in daylight.
  parchment: {
    id: "parchment", label: "Parchment", nodeStyle: "seal",
    blurb: "Aged paper with ink strokes and mineral pigments",
    background3d: "#efe3c8",
    hub: "#A8721C", hubLabel: "#6B3F0E", nodeLabel: "#2B2118", halo: "rgba(244,234,208,0.95)",
    ink: "#2B2118", highlight: "#8C2F1B", linkDim: "rgba(60,40,20,0.06)", linkBoost: 0.9,
    link: {
      verified: "rgba(36,110,78,0.6)", linked: "rgba(70,48,24,0.36)", inferred: "rgba(70,48,24,0.5)",
      review: "rgba(170,92,16,0.7)", disputed: "rgba(170,40,24,0.75)",
    },
    status: { verified: "#2B7A55", linked: "#6B5238", inferred: "#6B5238", review: "#A85C10", disputed: "#AA2818" },
    type: {
      Ruler: "#B24A2B", Dynasty: "#A8801F", PrincelyState: "#2F7D6B", Polity: "#2F4F8F", Place: "#8A7A58",
      ArchaeologicalSite: "#8C6A3A", Event: "#B8341F", Treaty: "#5A3E2B", CulturalReligiousFigure: "#A0566A",
      BritishOfficial: "#5E6B7A", Traveller: "#8A6A2A", Document: "#6C7478",
    },
    tagBg: "rgba(244,234,208,0.88)",
  },
  night: {
    id: "night", label: "Night", nodeStyle: "glow",
    blurb: "Near-black ground with glowing gold hubs",
    background3d: "#000000",
    hub: "#E3BE7B", hubLabel: "#E3BE7B", nodeLabel: "rgba(236,230,217,0.92)", halo: "rgba(0,0,0,0.9)",
    ink: "#000000", highlight: "#E3BE7B", linkDim: "rgba(197,209,216,0.035)", linkBoost: 0.85,
    link: {
      verified: "rgba(143,196,162,0.40)", linked: "rgba(228,210,168,0.22)", inferred: "rgba(197,209,216,0.42)",
      review: "rgba(222,164,104,0.50)", disputed: "rgba(214,104,82,0.55)",
    },
    status: statusNight, type: typeNight, tagBg: "rgba(6,8,7,0.82)",
  },
};

export const THEME_ORDER: GraphThemeId[] = ["pahari", "parchment", "night"];
const KEY = "atlas-graph-theme";

let current: GraphThemeId = "pahari";
try { const s = localStorage.getItem(KEY) as GraphThemeId | null; if (s && THEMES[s]) current = s; } catch { /* storage unavailable */ }
const listeners = new Set<() => void>();
const apply = () => { try { document.documentElement.dataset.gtheme = current; } catch { /* no document */ } };
apply();

export function setGraphTheme(id: GraphThemeId) {
  current = id; apply();
  try { localStorage.setItem(KEY, id); } catch { /* storage unavailable */ }
  listeners.forEach((l) => l());
}

export function useGraphTheme(): GraphTheme {
  const id = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => current);
  return THEMES[id];
}
