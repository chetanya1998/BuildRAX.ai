import { useStore, useViewport } from "@xyflow/react";
import { MousePointer2 } from "lucide-react";
import type { FlowPreviewStep } from "@/lib/domain/flow-preview";
import type { ArchitectureNode } from "@/lib/domain/schema";
import styles from "./preview-guides.module.css";

export function PreviewGuides({ step, nodes }: {
  step: FlowPreviewStep | null; nodes: ArchitectureNode[];
}) {
  const { x, y, zoom } = useViewport();
  const width = useStore(s => s.width);
  const height = useStore(s => s.height);
  if (!nodes.length || !width || !height) return null;
  const boxes = nodes.map(n => ({
    id:n.id, left:x+zoom*n.position.x, top:y+zoom*n.position.y,
    w:zoom*n.dimensions.width, h:zoom*n.dimensions.height,
  }));
  const target = boxes.find(b=>b.id===step?.to.id) ?? boxes[boxes.length-1];
  const source = boxes.find(b=>b.id===step?.arc?.from.id) ?? (step ? target : boxes[0]);
  const occupied = [...boxes];
  return <div className={styles.guides} aria-hidden="true">
    {[source,target].map((box,i)=>{
      const role = i ? "Software Engineer" : "Senior Architect";
      // Attach to opposite corners. Prefer a small pointer to a label over a node.
      const above = box.top-30, below = box.top+box.h+4;
      const side = i ? below : above;
      const anchor = i ? box.left+box.w : box.left;
      const place = (w:number) => {
        const left = Math.max(2,Math.min(width-w-2,anchor-(i ? 18 : w-18)));
        const top = Math.max(2,Math.min(height-28,side));
        return {left,top,w,h:26,id:role};
      };
      const full = place(139);
      const compact = Math.abs(full.left + (i ? 18 : full.w-18) - anchor)>10 || width<480 || occupied.some(b=>full.left<b.left+b.w && full.left+full.w>b.left && full.top<b.top+b.h && full.top+full.h>b.top);
      const pos = compact ? {...place(20),left:Math.max(2,Math.min(width-22,anchor-10))} : full;
      occupied.push(pos);
      return <span key={role} className={styles.guide} style={{left:pos.left,top:pos.top}} data-compact={compact}>
        <MousePointer2 size={18} fill="currentColor"/><b>{role}</b>
      </span>;
    })}
  </div>;
}
