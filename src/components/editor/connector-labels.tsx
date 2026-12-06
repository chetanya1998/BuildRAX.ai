import { EdgeLabelRenderer, getBezierPath, getSmoothStepPath, getStraightPath, Position } from "@xyflow/react";
import { useMemo } from "react";
import type { Connector, Diagram } from "@/lib/domain/schema";
import styles from "./editor.module.css";

type Point = { x: number; y: number };
type Box = Point & { width: number; height: number };
const padding = 7;
const lineHeight = 15;
const columnWidth = 7;
const cellSize = 128;

function labelLines(text: string) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if (line && line.length + word.length + 1 > 24) { lines.push(line); line = ""; }
    line = line ? `${line} ${word}` : word;
    while (line.length > 24) { lines.push(line.slice(0, 24)); line = line.slice(24); }
  }
  if (line) lines.push(line);
  return lines;
}

function labelAnchor(source: Box, target: Box, routing: Connector["routing"]) {
  const params = {
    sourceX: source.x + source.width, sourceY: source.y + source.height / 2, sourcePosition: Position.Right,
    targetX: target.x, targetY: target.y + target.height / 2, targetPosition: Position.Left,
  };
  const path = routing === "straight" ? getStraightPath : routing === "curved" ? getBezierPath : getSmoothStepPath;
  const [, x, y] = path(params);
  return { x, y };
}

function occupiedSpace() {
  const cells = new Map<string, Box[]>();
  const large: Box[] = [];
  const all: Box[] = [];
  function keys(box: Box) {
    const minCol = Math.floor(box.x / cellSize);
    const minRow = Math.floor(box.y / cellSize);
    const countCols = Math.floor((box.x + box.width) / cellSize) - minCol + 1;
    const countRows = Math.floor((box.y + box.height) / cellSize) - minRow + 1;
    if (!Number.isSafeInteger(minCol) || !Number.isSafeInteger(minRow) || !(countCols * countRows <= 64)) return [];
    const result: string[] = [];
    for (let col = 0; col < countCols; col++) {
      for (let row = 0; row < countRows; row++) result.push(`${minCol + col},${minRow + row}`);
    }
    return result;
  }
  return {
    add(box: Box) {
      all.push(box);
      const buckets = keys(box);
      if (!buckets.length) large.push(box);
      for (const key of buckets) {
        const items = cells.get(key);
        if (items) items.push(box);
        else cells.set(key, [box]);
      }
    },
    intersects(box: Box) {
      const overlaps = (other: Box) => box.x < other.x + other.width && box.x + box.width > other.x && box.y < other.y + other.height && box.y + box.height > other.y;
      const buckets = keys(box);
      return buckets.length ? large.some(overlaps) || buckets.some((key) => cells.get(key)?.some(overlaps)) : all.some(overlaps);
    },
  };
}

function boxAt(point: Point, width: number, height: number): Box {
  return { x: point.x - width / 2 - padding, y: point.y - height / 2 - padding, width: width + padding * 2, height: height + padding * 2 };
}

const offsets = [{ x: 0, y: 0 }, ...[24, 42, 65, 90, 125, 165, 215].flatMap((step) => [
  { x: 0, y: -step }, { x: 0, y: step }, { x: -step, y: 0 }, { x: step, y: 0 },
  { x: -step, y: -step }, { x: step, y: -step }, { x: -step, y: step }, { x: step, y: step },
])];

export function arrangeConnectorLabels(nodes: Diagram["nodes"], connectors: Diagram["connectors"], primitives: Diagram["primitives"] = []) {
  const byId = new Map(nodes.map(({ id, position, dimensions }) => [id, { ...position, ...dimensions }]));
  const occupied = occupiedSpace();
  for (const box of byId.values()) occupied.add(box);
  const foreground = primitives.filter(({ kind }) => kind === "text" || kind === "sticky-note" || kind === "image");
  for (const { position, dimensions } of foreground) occupied.add({ ...position, ...dimensions });
  let overflowY = Math.max(0, ...[...byId.values()].map(({ y, height }) => y + height), ...foreground.map(({ position, dimensions }) => position.y + dimensions.height)) + 32;
  return connectors.flatMap((connector) => {
    const from = byId.get(connector.source);
    const to = byId.get(connector.target);
    if (!from || !to) return [];
    const text = connector.label || connector.type;
    const lines = labelLines(text);
    const width = Math.max(...lines.map((line) => line.length)) * columnWidth + 14;
    const height = lines.length * lineHeight + 8;
    const anchor = labelAnchor(from, to, connector.routing);
    // Keep misplaced labels near their own wire before searching wider rows.
    const place = offsets.map((offset) => ({ x: anchor.x + offset.x, y: anchor.y + offset.y }))
      .find((point) => !occupied.intersects(boxAt(point, width, height)));
    const point = place ?? { x: anchor.x, y: overflowY + height / 2 };
    if (!place) overflowY += height + padding * 2;
    occupied.add(boxAt(point, width, height));
    return [{ id: connector.id, text, lines, anchor, point, width, height }];
  });
}

export function ConnectorLabels({ labels, selectedId, activeId, focusedIds }: {
  labels: ReturnType<typeof arrangeConnectorLabels>;
  selectedId?: string | null;
  activeId?: string;
  focusedIds?: string[];
}) {
  const focused = useMemo(() => focusedIds && new Set(focusedIds), [focusedIds]);
  return <EdgeLabelRenderer>
    <div className={styles.connectorLabels} aria-hidden="true">
      {labels.map(({ id, text, lines, anchor, point, width, height }) => {
        const active = id === selectedId || id === activeId;
        const dx = point.x - anchor.x;
        const dy = point.y - anchor.y;
        const leader = Math.abs(dx) > width / 2 || Math.abs(dy) > height / 2;
        return <div key={id} data-active={active} data-dimmed={!!focused && !focused.has(id)}>
          {leader && <span className={styles.connectorLeader} style={{ left: anchor.x, top: anchor.y, width: Math.hypot(dx, dy), transform: `rotate(${Math.atan2(dy, dx)}rad)` }} />}
          <div className={styles.connectorLabel} data-connector-label={id} title={text} style={{ left: point.x, top: point.y, width, height }}>
            {lines.map((line, index) => <span key={index}>{line}</span>)}
          </div>
        </div>;
      })}
    </div>
  </EdgeLabelRenderer>;
}
