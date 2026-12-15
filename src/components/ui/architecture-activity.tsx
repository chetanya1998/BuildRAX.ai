import { Check, Layers3, MousePointer2, Sparkles } from "lucide-react";
import { categoryMeta } from "@/lib/domain/catalog";
import type { Diagram } from "@/lib/domain/schema";
import styles from "./architecture-activity.module.css";

export const architectureActivitySteps = ["plan", "design", "check", "layout"] as const;
export type ArchitectureActivityStep = typeof architectureActivitySteps[number];

const steps = {
  plan: { label: "Read the brief", detail: "Pick out what this system needs to do." },
  design: { label: "Design the system", detail: "Choose components and connect their data flows." },
  check: { label: "Check the design", detail: "Check that the pieces and connections fit together." },
  layout: { label: "Arrange the canvas", detail: "Place components and prepare both design views." },
};

const cursorPositions = {
  plan: [[15, 20], [47, 46], [77, 69]],
  design: [[24, 17], [56, 41], [83, 67]],
  check: [[17, 25], [46, 49], [72, 73]],
  layout: [[28, 18], [55, 44], [81, 70]],
} as const;
const cursors = [
  { label: "Senior Architect", steps: ["plan"], color: "planner" },
  { label: "Principal Architect", steps: ["design", "check"], color: "designer" },
  { label: "Software Engineer", steps: ["layout"], color: "reviewer" },
] satisfies { label: string; steps: ArchitectureActivityStep[]; color: string }[];

type Props = {
  message: string;
} & ({ kind: "generation"; step: ArchitectureActivityStep; progress: number; model: string; diagram?: Diagram } | { kind: "proposal" });

function Blueprint({ step }: { step: ArchitectureActivityStep }) {
  return <div className={styles.blueprint} aria-hidden="true">
    <svg className={styles.sketch} viewBox="0 0 400 184" preserveAspectRatio="xMidYMid meet">
      <g className={styles.sketchEdges}>
        <path d="M112 70H157 M241 70H289 M199 93V128H290 M199 93V128H110" />
      </g>
      <g className={styles.sketchNodes}>
        <g><rect x="29" y="46" width="83" height="46" rx="9" /><circle cx="44" cy="68" r="3" /><path d="M55 64H93 M55 73H83" /></g>
        <g><rect x="157" y="46" width="84" height="46" rx="9" /><circle cx="172" cy="68" r="3" /><path d="M183 64H222 M183 73H213" /></g>
        <g><rect x="289" y="46" width="83" height="46" rx="9" /><circle cx="304" cy="68" r="3" /><path d="M315 64H353 M315 73H342" /></g>
        <g><rect x="29" y="112" width="83" height="41" rx="9" /><circle cx="44" cy="132" r="3" /><path d="M55 128H93 M55 137H82" /></g>
        <g><rect x="289" y="112" width="83" height="41" rx="9" /><circle cx="304" cy="132" r="3" /><path d="M315 128H354 M315 137H342" /></g>
      </g>
    </svg>
    {cursors.map(({ label, steps: activeSteps, color }, index) => {
      const [x, y] = cursorPositions[step][index];
      return <div key={color} className={styles.cursor} data-cursor={color} data-active={activeSteps.some((activeStep) => activeStep === step)} style={{ left: `${x}%`, top: `${y}%` }}>
        <span><MousePointer2 size={16} fill="currentColor" /><small>{label}</small></span>
      </div>;
    })}
    <span className={styles.previewLabel}>Layout preview</span>
  </div>;
}

function FinishedDiagram({ diagram }: { diagram: Diagram }) {
  if (!diagram.nodes.length) return null;
  const byId = new Map(diagram.nodes.map((node) => [node.id, node]));
  const left = Math.min(...diagram.nodes.map(({ position }) => position.x)) - 14;
  const top = Math.min(...diagram.nodes.map(({ position }) => position.y)) - 14;
  const right = Math.max(...diagram.nodes.map(({ position, dimensions }) => position.x + dimensions.width)) + 14;
  const bottom = Math.max(...diagram.nodes.map(({ position, dimensions }) => position.y + dimensions.height)) + 14;
  return <div className={`${styles.blueprint} ${styles.finished}`} role="img" aria-label={`${diagram.title} architecture preview`}>
    <svg viewBox={`${left} ${top} ${right - left} ${bottom - top}`} aria-hidden="true">
      {diagram.connectors.map(({ id, source, target }) => {
        const from = byId.get(source);
        const to = byId.get(target);
        if (!from || !to) return null;
        const forward = to.position.x >= from.position.x;
        const startX = from.position.x + (forward ? from.dimensions.width : 0);
        const endX = to.position.x + (forward ? 0 : to.dimensions.width);
        const startY = from.position.y + from.dimensions.height / 2;
        const endY = to.position.y + to.dimensions.height / 2;
        const midX = (startX + endX) / 2;
        return <path key={id} className={styles.finishedEdge} d={`M${startX} ${startY} H${midX} V${endY} H${endX}`} />;
      })}
      {diagram.nodes.map(({ id, position: { x, y }, dimensions: { width, height }, name, category }) => {
        const length = Math.floor((width - 43) / 8);
        const label = name.length > length ? `${name.slice(0, length - 1).trimEnd()}…` : name;
        return <g key={id}>
          <rect className={styles.finishedNode} x={x} y={y} width={width} height={height} rx="14" />
          <circle cx={x + 19} cy={y + height / 2} r="5" fill={categoryMeta[category].color} />
          <text x={x + 31} y={y + height / 2} dominantBaseline="central">{label}</text>
        </g>;
      })}
    </svg>
  </div>;
}

export function ArchitectureActivity(props: Props) {
  const step = props.kind === "generation" ? props.step : "design";
  const diagram = props.kind === "generation" ? props.diagram : undefined;
  const activeIndex = architectureActivitySteps.indexOf(step);
  return <section className={styles.activity} data-kind={props.kind} data-step={step} data-ready={Boolean(diagram)} aria-label={props.kind === "generation" ? "Architecture design activity" : "Canvas AI activity"}>
    <div className={styles.heading}>
      <span className={styles.headingIcon} aria-hidden="true">{diagram ? <Check size={16} /> : props.kind === "proposal" || props.model !== "Basic draft" ? <Sparkles size={16} /> : <Layers3 size={16} />}</span>
      <p role="status">{props.message}</p>
      {props.kind === "generation" && props.model && <span className={styles.model}>{props.model}</span>}
    </div>
    <div className={styles.workbench}>
      {diagram ? <FinishedDiagram diagram={diagram} /> : <Blueprint step={step} />}
      {props.kind === "generation" && <ol className={styles.steps} aria-label="Architecture design stages">
        {architectureActivitySteps.map((id, index) => {
          const complete = Boolean(diagram) || index < activeIndex;
          const active = !diagram && index === activeIndex;
          return <li key={id} data-state={complete ? "complete" : active ? "current" : "waiting"} aria-current={active ? "step" : undefined}>
            <span className={styles.stepMark}>{complete ? <Check size={12} aria-label="Completed" /> : <span aria-hidden="true" />}</span>
            <div><strong>{steps[id].label}</strong>{active && <p>{steps[id].detail}</p>}</div>
          </li>;
        })}
      </ol>}
    </div>
    {props.kind === "generation" && <div className={styles.progressRow}>
      <progress className={styles.progress} aria-label="Architecture generation progress" max={100} value={props.progress || undefined} />
      <span aria-hidden="true">{props.progress > 0 ? `${props.progress}%` : "Starting"}</span>
    </div>}
  </section>;
}
