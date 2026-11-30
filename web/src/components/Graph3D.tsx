import React, { useCallback, useEffect, useMemo, useRef } from "react";
// @ts-ignore no bundled types
import { forceX, forceY, forceZ } from "d3-force-3d";
// @ts-ignore no bundled types
import * as THREE from "three";
// @ts-ignore no bundled types
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import ForceGraph3D from "react-force-graph-3d";
import SpriteText from "three-spritetext";
import { STATUS_META, TYPE_META, displayStatus } from "../meta";
import { curveOf, isHeld } from "../graphStyle";
import { useGraphTheme } from "../graphTheme";
import type { Claim } from "../types";

function glowTexture(): any {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.18, "rgba(255,255,255,0.7)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.14)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** Flat painted disc with an ink outline and an inner ring, for the non-night themes. */
function sealTexture(fill: string, ink: string, hub: boolean): any {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.beginPath(); g.arc(64, 64, 58, 0, 2 * Math.PI);
  g.fillStyle = fill; g.fill();
  g.lineWidth = hub ? 7 : 5; g.strokeStyle = ink; g.stroke();
  if (hub) { g.lineWidth = 4; g.beginPath(); g.arc(64, 64, 30, 0, 2 * Math.PI); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  if ((THREE as any).SRGBColorSpace) t.colorSpace = (THREE as any).SRGBColorSpace; // keep the painted colours true, not washed out
  return t;
}

/** Optional 3D view. Loaded only when a reader switches to 3D. */
export default function Graph3D({ data, width, height, selectedId, degree, hubs, onSelectNode, onSelectLink }: {
  data: { nodes: any[]; links: any[] }; width: number; height: number; selectedId: string | null;
  degree: Record<string, number>; hubs: Set<string>;
  onSelectNode: (id: string) => void; onSelectLink: (c: Claim) => void;
}) {
  const ref = useRef<any>(null);
  const theme = useGraphTheme();
  const glow = theme.nodeStyle === "glow";
  const tex = useMemo(() => glowTexture(), []);
  const seals = useMemo(() => new Map<string, any>(), [theme]);

  useEffect(() => {
    const fg = ref.current;
    if (!fg) return;
    // pull loose clusters toward the centre so the galaxy stays compact
    fg.d3Force("x", forceX(0).strength(0.08));
    fg.d3Force("y", forceY(0).strength(0.08));
    fg.d3Force("z", forceZ(0).strength(0.08));
    fg.d3ReheatSimulation();
  }, [data]);

  useEffect(() => {
    const fg = ref.current;
    if (!glow || !fg?.postProcessingComposer) return;
    const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.45, 0.5, 0.35);
    fg.postProcessingComposer().addPass(bloom);
    return () => { try { fg.postProcessingComposer().removePass(bloom); } catch { /* view already gone */ } };
  }, [width, height, glow]);

  const nodeThreeObject = useCallback((node: any) => {
    const hub = hubs.has(node.id);
    const color = hub ? theme.hub : theme.type[node.type as keyof typeof theme.type];
    const size = (hub ? 11 : 5) + Math.sqrt(degree[node.id] ?? 0) * (hub ? 2.4 : 1.2);
    const group = new THREE.Group();
    if (glow) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity: hub ? 0.95 : 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
      sprite.scale.set(size * 2.2, size * 2.2, 1);
      group.add(sprite);
    } else {
      const k = `${color}|${hub}`;
      if (!seals.has(k)) seals.set(k, sealTexture(color, theme.ink, hub));
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: seals.get(k), transparent: true }));
      sprite.scale.set(size * 1.5, size * 1.5, 1);
      group.add(sprite);
    }
    if (hub || node.id === selectedId) {
      const label = new SpriteText(node.name);
      label.color = node.id === selectedId ? theme.highlight : theme.hubLabel;
      label.fontFace = '"Cormorant Garamond", Georgia, serif';
      label.fontStyle = "italic";
      label.fontWeight = "600";
      label.textHeight = glow ? 6 : 7.5;
      if (!glow) { (label as any).backgroundColor = theme.halo; (label as any).padding = 1.2; (label as any).borderRadius = 2; }
      (label as any).position.y = size * (glow ? 0.9 : 0.8) + 4;
      group.add(label as any);
    }
    return group;
  }, [hubs, degree, selectedId, tex, theme, glow, seals]);

  return (
    <ForceGraph3D
      ref={ref}
      graphData={data}
      cooldownTicks={120}
      onEngineStop={() => ref.current?.zoomToFit(600, 30)}
      width={width}
      height={height}
      backgroundColor={theme.background3d}
      nodeThreeObject={nodeThreeObject}
      nodeLabel={(n: any) => `${n.name} · ${TYPE_META[n.type as keyof typeof TYPE_META].label}`}
      linkColor={(l: any) => theme.link[displayStatus(l)]}
      linkOpacity={0.9}
      linkWidth={glow ? 0.15 : 0.35}
      linkCurvature={(l: any) => curveOf(l)}
      linkDirectionalParticles={(l: any) => (isHeld(l) ? 3 : 0)}
      linkDirectionalParticleWidth={1.4}
      linkDirectionalParticleColor={(l: any) => theme.status[displayStatus(l)]}
      linkDirectionalParticleSpeed={0.006}
      onNodeClick={(n: any) => onSelectNode(n.id)}
      onLinkClick={(l: any) => onSelectLink(l)}
    />
  );
}
