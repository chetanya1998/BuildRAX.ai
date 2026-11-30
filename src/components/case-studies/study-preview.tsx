import { catalogByType, categoryMeta } from "@/lib/domain/catalog";
import type { CaseStudy, StudyFeature } from "@/lib/case-studies/model";
import styles from "./case-studies.module.css";

export function StudyPreview({ study, feature }: { study: CaseStudy; feature?: StudyFeature }) {
  const handoffs = (feature ? [feature] : study.features).flatMap((item) => item[3]);
  const active = new Set(handoffs.flatMap(([from, to]) => [from, to]));
  const columns = study.columns.map((column) => column.filter(([id]) => !feature || active.has(id))).filter((column) => column.length);
  const maxRows = Math.max(...columns.map((nodes) => nodes.length));
  const width = feature ? 532 : 392;
  const height = Math.max(feature ? 96 : 118, maxRows * 29 + 14);
  const stride = (width - 22) / columns.length;
  const nodeWidth = Math.min(stride - 21, feature ? 124 : 93);
  const nodeHeight = 23;
  const cards = new Map(columns.flatMap((column, x) => column.map(([id, type, name], y) => [id, {
    name, left: 11 + x * stride + (stride - nodeWidth) / 2, top: (height - (column.length - 1) * 29 - nodeHeight) / 2 + y * 29,
    color: categoryMeta[catalogByType.get(type)?.category ?? "compute"].color,
  }] as const)));
  const arrows = new Map(handoffs.map(([from, to, , , direction]) => [JSON.stringify([from, to]), { from, to, both: direction === "bidirectional" }]));
  const marker = `preview-${study.id}-${feature ? study.features.indexOf(feature) : "system"}`;

  return <figure className={styles.flow} data-feature-preview={!!feature} aria-label={feature ? feature[0] + " diagram" : study.name + " architecture preview"}>
    <svg className={styles.thumbnail} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <defs><marker id={marker} viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 1 1 L 6 4 L 1 7" /></marker></defs>
      {Array.from(arrows, ([key, { from, to, both }]) => {
        const source = cards.get(from);
        const target = cards.get(to);
        if (!source || !target) return null;
        const sameColumn = target.left === source.left;
        const forward = target.left > source.left;
        const start = source.left + (forward || sameColumn ? nodeWidth : 0);
        const end = target.left + (forward ? 0 : nodeWidth);
        const mid = sameColumn ? start + 10 : (start + end) / 2;
        const startY = source.top + nodeHeight / 2;
        const endY = target.top + nodeHeight / 2;
        return <path key={key} d={`M ${start} ${startY} C ${mid} ${startY} ${mid} ${endY} ${end} ${endY}`} markerEnd={`url(#${marker})`} markerStart={both ? `url(#${marker})` : undefined} />;
      })}
      {Array.from(cards, ([id, { name, left, top, color }]) => {
        const visibleCharacters = Math.floor((nodeWidth - 15) / 5.2);
        const caption = name.length > visibleCharacters ? name.slice(0, visibleCharacters - 1).trimEnd() + "…" : name;
        return <g key={id}>
          <title>{name}</title>
          <rect className={styles.thumbnailNode} x={left} y={top} width={nodeWidth} height={nodeHeight} rx={4} />
          <circle cx={left + 7} cy={top + nodeHeight / 2} r={2} fill={color} stroke="none" />
          <text x={left + 13} y={top + 15}>{caption}</text>
        </g>;
      })}
    </svg>
    <figcaption>{feature ? "Feature map" : "System map"} <span>{cards.size} roles</span></figcaption>
  </figure>;
}
