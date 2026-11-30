import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D from "react-force-graph-2d";
// @ts-ignore no bundled types
import { forceX, forceY } from "d3-force-3d";
import { STATUS_META, TYPE_META, displayStatus, idOf, predicateLabel } from "../meta";
import type { Claim, Entity } from "../types";
import { curveOf, degreeMap, hubSet, isHeld, rgba } from "../graphStyle";
import { useGraphTheme } from "../graphTheme";

const ForceGraph3D = lazy(() => import("./Graph3D"));

export interface GraphCanvasProps {
  nodes: Entity[];
  links: Claim[];
  selectedId?: string | null;
  onSelectNode?: (id: string | null) => void;
  onSelectLink?: (claim: Claim) => void;
  mode?: "2d" | "3d";
  showLabels?: "all" | "focus";
  autoFit?: boolean;
  interactive?: boolean;
}

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 600, height: 400 });
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

function drawShape(ctx: CanvasRenderingContext2D, shape: string, x: number, y: number, r: number) {
  ctx.beginPath();
  if (shape === "circle") ctx.arc(x, y, r, 0, 2 * Math.PI);
  else if (shape === "square") ctx.roundRect(x - r, y - r, 2 * r, 2 * r, r * 0.3);
  else if (shape === "diamond") { ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x + r * 1.25, y); ctx.lineTo(x, y + r * 1.25); ctx.lineTo(x - r * 1.25, y); ctx.closePath(); }
  else { for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; const px = x + r * 1.15 * Math.cos(a), py = y + r * 1.15 * Math.sin(a); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); } ctx.closePath(); }
}

export default function GraphCanvas({
  nodes, links, selectedId = null, onSelectNode, onSelectLink, mode = "2d", showLabels = "all", autoFit = true, interactive = true,
}: GraphCanvasProps) {
  const [wrapRef, size] = useSize<HTMLDivElement>();
  const fgRef = useRef<any>(null);
  const theme = useGraphTheme();
  const [hover, setHover] = useState<string | null>(null);

  // force-graph mutates its inputs, so hand it copies
  const data = useMemo(() => ({
    nodes: nodes.map((n) => ({ ...n })),
    links: links.map((l) => ({ ...l, source: idOf(l.source), target: idOf(l.target) })),
  }), [nodes, links]);

  const degree = useMemo(() => degreeMap(data.links), [data]);
  const hubs = useMemo(() => hubSet(degree, data.nodes.length, interactive ? 9 : 4), [degree, data.nodes.length, interactive]);

  const focus = selectedId ?? hover;
  const neighbours = useMemo(() => {
    if (!focus) return null;
    const s = new Set([focus]);
    data.links.forEach((l) => {
      const a = idOf(l.source), b = idOf(l.target);
      if (a === focus) s.add(b);
      if (b === focus) s.add(a);
    });
    return s;
  }, [focus, data]);

  useEffect(() => {
    const fg = fgRef.current;
    if (!fg || mode !== "2d") return;
    fg.d3Force("charge")?.strength(-170);
    fg.d3Force("link")?.distance(46);
    // gentle pull to the centre keeps unconnected clusters on screen
    fg.d3Force("x", forceX(0).strength(0.06));
    fg.d3Force("y", forceY(0).strength(0.06));
  }, [data, mode]);

  const centerOnSelected = useCallback(() => {
    if (!selectedId || !fgRef.current) return false;
    const n = data.nodes.find((x) => x.id === selectedId) as Entity | undefined;
    if (n?.x === undefined) return false;
    // keep the node clear of the side panel (desktop) or bottom sheet (phone)
    const k = 2.4;
    const dx = interactive && size.width >= 720 ? 210 / k : 0;
    const dy = interactive && size.width < 720 ? (size.height * 0.25) / k : 0;
    fgRef.current.centerAt(n.x + dx, (n.y ?? 0) + dy, 600);
    fgRef.current.zoom(k, 600);
    return true;
  }, [selectedId, data, interactive, size.width, size.height]);

  useEffect(() => { if (mode === "2d") centerOnSelected(); }, [centerOnSelected, mode]);

  const isLit = useCallback((id: string) => !neighbours || neighbours.has(id), [neighbours]);
  const linkLit = useCallback((l: Claim) => !focus || idOf(l.source) === focus || idOf(l.target) === focus, [focus]);

  const nodeCanvasObject = useCallback((node: any, ctx: CanvasRenderingContext2D, scale: number) => {
    if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) return; // not laid out yet
    const meta = TYPE_META[node.type as keyof typeof TYPE_META];
    const hub = hubs.has(node.id);
    const lit = isLit(node.id);
    const r = hub ? 4.2 + Math.sqrt(degree[node.id] ?? 0) * 1.5 : 2.4 + Math.sqrt(degree[node.id] ?? 0) * 1.0;
    const color = hub ? theme.hub : theme.type[node.type as keyof typeof theme.type];
    const boost = node.id === focus ? 1.5 : 1;
    ctx.globalAlpha = lit ? 1 : 0.12;
    if (theme.nodeStyle === "glow") {
      // soft bloom
      const reach = r * (hub ? 5.5 : 3.6) * boost;
      const g = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, reach);
      g.addColorStop(0, rgba(color, hub ? 0.5 : 0.34));
      g.addColorStop(0.35, rgba(color, hub ? 0.16 : 0.09));
      g.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(node.x, node.y, reach, 0, 2 * Math.PI); ctx.fill();
      // core, keeping the shape that encodes the entity type
      drawShape(ctx, meta.shape, node.x, node.y, r);
      ctx.fillStyle = rgba(color, hub ? 1 : 0.9);
      ctx.fill();
      ctx.fillStyle = "rgba(255,248,230,0.85)";
      ctx.beginPath(); ctx.arc(node.x - r * 0.18, node.y - r * 0.18, r * 0.38, 0, 2 * Math.PI); ctx.fill();
    } else {
      // flat painted shape with a fine ink outline; hubs also carry an inner seal ring
      const sr = r * (node.id === focus ? 1.15 : 1);
      drawShape(ctx, meta.shape, node.x, node.y, sr);
      ctx.fillStyle = color; ctx.fill();
      ctx.lineWidth = (hub ? 1.1 : 0.8) / scale; ctx.strokeStyle = theme.ink; ctx.stroke();
      if (hub) {
        ctx.lineWidth = 0.7 / scale; ctx.strokeStyle = rgba(theme.ink.length === 7 ? theme.ink : "#000000", 0.7);
        ctx.beginPath(); ctx.arc(node.x, node.y, sr * 0.5, 0, 2 * Math.PI); ctx.stroke();
      }
    }
    if (node.id === selectedId) {
      ctx.lineWidth = 1.4 / scale; ctx.strokeStyle = theme.highlight;
      ctx.beginPath(); ctx.arc(node.x, node.y, r + 5 / scale, 0, 2 * Math.PI); ctx.stroke();
    }
    // labels: hubs always, everything else only for the focused neighbourhood
    const showLabel = hub ? scale > 0.35 || !!focus : lit && !!focus;
    if (showLabel && (showLabels === "all" || (lit && !!focus))) {
      const fs = Math.max((hub ? 14 : 11.5) / scale, 2.6);
      ctx.font = `${hub ? "italic 600" : "500"} ${fs}px "Cormorant Garamond", Georgia, serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.shadowColor = theme.halo; ctx.shadowBlur = 5;
      ctx.fillStyle = hub ? theme.hubLabel : theme.nodeLabel;
      ctx.fillText(node.name, node.x, node.y + r + 3 / scale);
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
  }, [degree, hubs, isLit, selectedId, showLabels, focus, theme]);

  const linkColor = useCallback((l: any) => {
    if (!linkLit(l)) return theme.linkDim;
    const c = theme.link[displayStatus(l)];
    return focus ? c.replace(/[\d.]+\)$/, `${theme.linkBoost})`) : c;
  }, [linkLit, focus, theme]);

  const linkCanvasObjectMode = () => "after";
  const linkCanvasObject = useCallback((l: any, ctx: CanvasRenderingContext2D, scale: number) => {
    if (!focus || !linkLit(l) || scale < 1.2) return;
    const a = l.source, b = l.target;
    if (typeof a !== "object" || typeof b !== "object") return;
    const fs = 9.5 / scale;
    ctx.font = `500 ${fs}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = predicateLabel(l.predicate);
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    const w = ctx.measureText(label).width;
    ctx.fillStyle = theme.tagBg;
    ctx.fillRect(x - w / 2 - 2 / scale, y - fs / 2 - 1.5 / scale, w + 4 / scale, fs + 3 / scale);
    ctx.fillStyle = theme.status[displayStatus(l)];
    ctx.fillText(label, x, y);
  }, [focus, linkLit, theme]);

  return (
    <div className="graph-canvas" ref={wrapRef}>
      {mode === "2d" ? (
        <ForceGraph2D
          ref={fgRef}
          width={size.width}
          height={size.height}
          graphData={data}
          backgroundColor="rgba(0,0,0,0)"
          nodeRelSize={4}
          nodeVal={(n: any) => 1 + (degree[n.id] ?? 0)}
          nodeLabel={(n: any) => `${n.name} · ${TYPE_META[n.type as keyof typeof TYPE_META].label}`}
          nodeCanvasObject={nodeCanvasObject}
          nodePointerAreaPaint={(node: any, color, ctx) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(node.x, node.y, 9, 0, 2 * Math.PI); ctx.fill(); }}
          linkColor={linkColor}
          linkWidth={(l: any) => (focus && linkLit(l) ? 1.3 : theme.nodeStyle === "seal" ? 0.7 : 0.55)}
          linkCurvature={(l: any) => (focus && linkLit(l) ? 0 : curveOf(l))}
          linkLineDash={(l: any) => STATUS_META[displayStatus(l)].dash}
          linkDirectionalParticles={(l: any) => (isHeld(l) ? 2 : 0)}
          linkDirectionalParticleWidth={2}
          linkDirectionalParticleSpeed={0.006}
          linkDirectionalParticleColor={(l: any) => theme.status[displayStatus(l)]}
          linkLabel={(l: any) => `${predicateLabel(l.predicate)} · ${STATUS_META[displayStatus(l)].label}`}
          linkCanvasObjectMode={linkCanvasObjectMode}
          linkCanvasObject={linkCanvasObject}
          onNodeClick={interactive ? (n: any) => onSelectNode?.(n.id) : undefined}
          onNodeHover={interactive ? (n: any) => setHover(n?.id ?? null) : undefined}
          onLinkClick={interactive ? (l: any) => onSelectLink?.(l) : undefined}
          onBackgroundClick={interactive ? () => onSelectNode?.(null) : undefined}
          enableZoomInteraction={interactive}
          enablePanInteraction={interactive}
          enableNodeDrag={interactive}
          cooldownTicks={120}
          onEngineStop={() => { if (!centerOnSelected() && autoFit) fgRef.current?.zoomToFit(400, 40); }}
        />
      ) : (
        <Suspense fallback={<div className="graph-loading">Loading the 3D view…</div>}>
          <ForceGraph3D data={data} degree={degree} hubs={hubs} width={size.width} height={size.height} selectedId={selectedId}
                        onSelectNode={(id) => onSelectNode?.(id)} onSelectLink={(l) => onSelectLink?.(l)} />
        </Suspense>
      )}
    </div>
  );
}
