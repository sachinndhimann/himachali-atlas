import React, { useCallback, useEffect, useRef } from "react";
// @ts-ignore no bundled types
import { forceX, forceY, forceZ } from "d3-force-3d";
import ForceGraph3D from "react-force-graph-3d";
import SpriteText from "three-spritetext";
import { STATUS_META, TYPE_META, displayStatus } from "../meta";
import type { Claim } from "../types";

/** Optional "galaxy" view. Loaded only when a reader switches to 3D. */
export default function Graph3D({ data, width, height, selectedId, onSelectNode, onSelectLink }: {
  data: { nodes: any[]; links: any[] }; width: number; height: number; selectedId: string | null;
  onSelectNode: (id: string) => void; onSelectLink: (c: Claim) => void;
}) {
  const ref = useRef<any>(null);
  useEffect(() => {
    const fg = ref.current;
    if (!fg) return;
    // pull loose clusters toward the centre so the galaxy stays compact
    fg.d3Force("x", forceX(0).strength(0.08));
    fg.d3Force("y", forceY(0).strength(0.08));
    fg.d3Force("z", forceZ(0).strength(0.08));
    fg.d3ReheatSimulation();
  }, [data]);

  const nodeThreeObject = useCallback((node: any) => {
    const label = new SpriteText(node.name);
    label.color = node.id === selectedId ? "#F2EBDD" : TYPE_META[node.type as keyof typeof TYPE_META].color;
    label.textHeight = 4;
    label.backgroundColor = "rgba(30,43,35,0.6)";
    label.padding = 1.5;
    (label as any).position.y = 7;
    return label;
  }, [selectedId]);

  return (
    <ForceGraph3D
      ref={ref}
      graphData={data}
      cooldownTicks={120}
      onEngineStop={() => ref.current?.zoomToFit(600, 20)}
      width={width}
      height={height}
      backgroundColor="#1E2B23"
      nodeColor={(n: any) => TYPE_META[n.type as keyof typeof TYPE_META].color}
      nodeOpacity={0.95}
      nodeThreeObject={nodeThreeObject}
      nodeThreeObjectExtend
      linkColor={(l: any) => STATUS_META[displayStatus(l)].color}
      linkOpacity={0.6}
      linkWidth={(l: any) => (displayStatus(l) === "linked" || displayStatus(l) === "verified" ? 0.8 : 0.3)}
      linkDirectionalParticles={(l: any) => (displayStatus(l) === "inferred" || displayStatus(l) === "review" ? 3 : 0)}
      linkDirectionalParticleWidth={1.2}
      linkDirectionalArrowLength={3}
      linkDirectionalArrowRelPos={1}
      onNodeClick={(n: any) => onSelectNode(n.id)}
      onLinkClick={(l: any) => onSelectLink(l)}
    />
  );
}
