import { displayStatus, idOf } from "./meta";
import type { Claim, DisplayStatus } from "./types";

/** Warm gold used for hubs, headings' italic accent and citations on the dark graph surfaces. */
export const GOLD = "#E3BE7B";

export function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Links on a near-black ground: thin and faint, brighter for reviewed or held ones. */
export const DARK_LINK: Record<DisplayStatus, string> = {
  verified: "rgba(143,196,162,0.40)",
  linked: "rgba(228,210,168,0.22)",
  inferred: "rgba(197,209,216,0.42)",
  review: "rgba(222,164,104,0.50)",
  disputed: "rgba(214,104,82,0.55)",
};

export function degreeMap(links: { source: unknown; target: unknown }[]): Record<string, number> {
  const d: Record<string, number> = {};
  links.forEach((l) => {
    const a = idOf(l.source as never), b = idOf(l.target as never);
    d[a] = (d[a] ?? 0) + 1; d[b] = (d[b] ?? 0) + 1;
  });
  return d;
}

/** The handful of most-connected nodes. They get the gold glow and the only always-on labels. */
export function hubSet(degree: Record<string, number>, nodeCount: number, max = 9): Set<string> {
  const k = Math.max(3, Math.min(max, Math.round(nodeCount * 0.12)));
  return new Set(Object.entries(degree).sort((a, b) => b[1] - a[1]).slice(0, k).map(([id]) => id));
}

/** A stable small number from a claim, so each link keeps its own gentle curve. */
export function curveOf(c: Claim): number {
  let h = 0;
  const s = `${c.key ?? c.id}`;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  const m = 0.14 + (Math.abs(h) % 17) / 100;
  return h % 2 === 0 ? m : -m;
}

export const isHeld = (c: Claim) => {
  const s = displayStatus(c);
  return s === "inferred" || s === "review";
};
