import { ArrowUpRight } from "lucide-react";
import { categoryMeta } from "@/lib/domain/catalog";
import type { DiagramTemplate } from "@/lib/domain/templates";
import { componentDesign, componentEvidence } from "@/lib/reference-design/architecture";
import { documented } from "@/lib/reference-design/implementations";
import { TemplateLaunchButton } from "@/components/templates/template-launch-button";
import { CloneReferenceButton } from "@/components/templates/clone-reference-button";
import styles from "./architecture-breakdown.module.css";

export function ArchitectureBreakdown({ template, document }: { template: DiagramTemplate; document: string }) {
  const groups = componentDesign(template).groups;
  const product = template.id.startsWith("case-study/");
  const { nodes, connectors } = template.diagram;
  const byId = new Map(nodes.map((node) => [node.id, {
    ...node, left: 19 + Math.round(node.position.x * .54), top: 18 + Math.round(node.position.y * .5),
  }]));
  const cards = [...byId.values()];
  const cardWidth = 134;
  const cardHeight = 58;
  const width = Math.max(...cards.map(({ left }) => left)) + cardWidth + 26;
  const height = Math.max(...cards.map(({ top }) => top)) + cardHeight + 18;
  const arrowId = `architecture-arrow-${template.id.replaceAll("/", "-")}`;
  return <div className={styles.breakdown}>
    <section aria-labelledby="high-level-heading">
      <div className={styles.heading}>
        <div><h2 id="high-level-heading">High-level design</h2><p>{nodes.length} system roles · {connectors.length} connections</p></div>
      </div>
      <div className={styles.map} tabIndex={0} role="region" aria-label="High-level architecture map. Scroll to see the entire diagram.">
        <div className={styles.mapInner} style={{ width, height }} aria-hidden="true">
          <svg className={styles.connections} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            <defs><marker id={arrowId} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 1 1 L 7 4 L 1 7" /></marker></defs>
            {connectors.map((edge, index) => {
              const from = byId.get(edge.source);
              const to = byId.get(edge.target);
              if (!from || !to) return null;
              const offset = (index % 5 - 2) * 4;
              const startY = from.top + cardHeight / 2 + offset;
              const endY = to.top + cardHeight / 2 + offset;
              const forward = to.left > from.left;
              const startX = from.left + (forward || from.left === to.left ? cardWidth : 0);
              const endX = to.left + (forward ? 0 : cardWidth);
              const bend = from.left === to.left ? 22 : Math.max(18, Math.abs(endX - startX) * .38) * (forward ? 1 : -1);
              const controlX = startX === endX ? endX + bend : endX - bend;
              return <path key={edge.id} d={`M ${startX} ${startY} C ${startX + bend} ${startY}, ${controlX} ${endY}, ${endX} ${endY}`} markerEnd={`url(#${arrowId})`} markerStart={edge.direction === "bidirectional" ? `url(#${arrowId})` : undefined} />;
            })}
          </svg>
          {cards.map(({ id, name, category, left, top }) => <div className={styles.mapNode} key={id} style={{ left, top, width: cardWidth, minHeight: cardHeight }}>
            <span>{categoryMeta[category].label}</span><strong>{name}</strong>
          </div>)}
        </div>
      </div>
      <details className={styles.handoffs}><summary>Read all connections</summary>
        <ul>{connectors.map((edge) => <li key={edge.id}>
          <strong>{byId.get(edge.source)?.name} {edge.direction === "bidirectional" ? "↔" : "→"} {byId.get(edge.target)?.name}</strong>
          <span>{edge.label}</span>
        </li>)}</ul>
      </details>
    </section>
    <section className={styles.components} aria-labelledby="component-design-heading">
      <div className={styles.heading}>
        <div><h2 id="component-design-heading">Component design</h2><p>{product ? "Company publications support documented components. Modeled roles show how the feature could work where implementation details are private." : "See the role of each component and the implementation options that support it."}</p></div>
        <div className={styles.actions}><TemplateLaunchButton template={template} document={document} label="Open component canvas" view="components" /><CloneReferenceButton referenceId={template.id + "/components"} /></div>
      </div>
      <div className={styles.componentList}>
        {groups.map(({ role, nodes: implementations }) => <details key={role.id} className={styles.role}>
          <summary><strong>{role.name}</strong><span>{implementations[0].technology || categoryMeta[role.category].label}</span></summary>
          <ul>{implementations.map((node) => {
            const evidence = componentEvidence(node);
            return <li key={node.id}>
              <div><strong>{node.name}</strong>{evidence && <span className={styles.evidence} data-documented={evidence.basis === documented}>{product && evidence.basis !== documented ? "Modeled role" : evidence.basis}</span>}</div>
              <p>{evidence?.explanation || node.description}</p>
              {evidence?.source && <a href={evidence.source}>{product ? "Product reference" : evidence.basis === documented ? "Source" : `${node.technology} documentation`} <ArrowUpRight size={13} aria-hidden="true" /></a>}
            </li>;
          })}</ul>
        </details>)}
      </div>
    </section>
  </div>;
}
