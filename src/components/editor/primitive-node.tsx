/* eslint-disable @next/next/no-img-element -- user-selected local data URLs cannot use Next image optimization. */
import { NodeResizer, type Node, type NodeProps } from "@xyflow/react";
import { useEffect, useRef } from "react";
import type { Diagram } from "@/lib/domain/schema";
import styles from "./editor.module.css";
import { privateAssetRenderUrl } from "@/lib/storage/asset-references";

type Primitive = Diagram["primitives"][number];
export type PrimitiveFlowNode = Node<{
  primitive: Primitive;
  onResize?: (width: number, height: number) => void;
  isEditing?: boolean;
  onTextEditActivate?: () => void;
  onTextEditStart?: () => void;
  onTextChange?: (text: string) => void;
  onTextEditEnd?: () => void;
  onTextEditCancel?: () => void;
}, "primitive">;

import { smoothFreehandPath } from "./freehand-buffer";

export function PrimitiveNode({ data, selected }: NodeProps<PrimitiveFlowNode>) {
  const item = data.primitive;
  const isNote = item.kind === "sticky-note";
  const textInputRef = useRef<HTMLTextAreaElement>(null);
  const arrowStyle = item.style.arrowStyle ?? "end";
  const arrowTexture = item.style.arrowTexture ?? "solid";
  const textStyle = {
    fontFamily: item.style.fontFamily === "hand" ? '"Noteworthy", "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive' : item.style.fontFamily === "serif" ? 'Georgia, "Times New Roman", serif' : item.style.fontFamily === "mono" ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : "var(--font)",
    fontSize: `${Math.max(12, Math.min(48, Number(item.style.fontSize ?? 20)))}px`,
    color: item.style.color ?? "var(--text)",
    fontWeight: item.style.fontWeight === "bold" ? 700 : 400,
    fontStyle: item.style.fontStyle === "italic" ? "italic" : "normal",
    textDecoration: item.style.textDecoration === "underline" ? "underline" : "none",
  };
  const points = item.kind === "freehand" ? (() => {
    try {
      const parsed = JSON.parse(item.style.points ?? "[]");
      return Array.isArray(parsed) ? parsed.filter((point): point is { x: number; y: number } => typeof point?.x === "number" && typeof point?.y === "number") : [];
    } catch { return []; }
  })() : [];
  useEffect(() => {
    if ((!isNote && item.kind !== "text") || !data.isEditing) return;
    const frame = window.requestAnimationFrame(() => textInputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [data.isEditing, isNote, item.kind]);

  let content;
  if (item.kind === "freehand") {
    content = <svg className={styles.freehandSvg} viewBox={`0 0 ${item.dimensions.width} ${item.dimensions.height}`} aria-label="Freehand drawing"><path d={smoothFreehandPath(points)} /></svg>;
  } else if (isNote && !data.isEditing) {
    content = <span className={styles.noteContent} title={item.text}>{item.text || "Double-click to write…"}</span>;
  } else if (item.kind === "text" || isNote) {
    content = <textarea
      ref={textInputRef}
      readOnly={!data.isEditing}
      className={`${styles.primitiveTextInput} nodrag nopan ${data.isEditing ? styles.primitiveTextEditing : ""}`}
      style={isNote ? undefined : textStyle}
      value={item.text}
      maxLength={1000}
      placeholder={isNote ? "Write a note…" : "Type here…"}
      aria-label={isNote ? "Sticky note text" : "Text label"}
      onClick={data.onTextEditActivate}
      onFocus={data.onTextEditStart}
      onChange={(event) => data.onTextChange?.(event.target.value)}
      onBlur={data.onTextEditEnd}
      onMouseDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        const save = event.key === "Enter" && (isNote ? event.metaKey || event.ctrlKey : !event.shiftKey);
        if (event.key === "Escape" || save) {
          event.preventDefault();
          if (!save) data.onTextEditCancel?.();
          event.currentTarget.blur();
        }
      }}
    />;
  } else if (item.kind === "image") {
    content = <img className={styles.primitiveImage} src={privateAssetRenderUrl(item.style.src ?? "")} alt={item.text || "Canvas image"} draggable={false} />;
  } else if (item.kind === "arrow" && arrowStyle === "both") {
    content = <span className={styles.primitive_arrowBothStart} aria-hidden="true" />;
  } else {
    content = <span>{item.text}</span>;
  }

  return <div className={`${styles.primitive} ${styles[`primitive_${item.kind}`]} ${item.kind === "arrow" && arrowStyle !== "end" ? styles[`primitive_arrow${arrowStyle[0].toUpperCase()}${arrowStyle.slice(1)}`] : ""} ${item.kind === "arrow" && arrowTexture !== "solid" ? styles[`primitive_arrow${arrowTexture[0].toUpperCase()}${arrowTexture.slice(1)}`] : ""} ${selected ? styles.primitiveSelected : ""}`}>
    <NodeResizer isVisible={selected && item.kind !== "freehand" && !data.isEditing} minWidth={isNote ? 125 : item.kind === "line" || item.kind === "arrow" ? 80 : 40} minHeight={isNote ? 88 : item.kind === "line" || item.kind === "arrow" ? 20 : 28} color="var(--accent)" onResizeEnd={(_, size) => data.onResize?.(size.width, size.height)} />
    {content}
  </div>;
}
