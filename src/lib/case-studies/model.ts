import { createConnector, createDiagram, createNode } from "@/lib/domain/factory";
import { diagramSchema, type Connector } from "@/lib/domain/schema";
import type { DiagramTemplate } from "@/lib/domain/templates";
import { caseDesignHighlights } from "./design-highlights";

export const studyCategories = ["Marketplaces", "Team collaboration", "Business platforms", "Developer infrastructure"] as const;

type Component = readonly [id: string, type: string, name: string];
type Handoff = readonly [from: string, to: string, type: Connector["type"], action: string, direction?: "bidirectional"];
export type StudyFeature = readonly [
  name: string,
  explanation: string,
  result: string,
  handoffs: readonly Handoff[],
];

export type CaseStudy = {
  id: string;
  name: string;
  category: (typeof studyCategories)[number];
  summary: string;
  tradeoff: string;
  evidence: string;
  sources: readonly (readonly [title: string, url: string])[];
  columns: readonly (readonly Component[])[];
  features: readonly StudyFeature[];
};

export const caseStudyScope = "This reference architecture models selected product workflows from public material. Component boundaries and connections are illustrative unless a source describes them.";

export function caseStudyComponentNames(study: CaseStudy) {
  return new Map(study.columns.flat().map(([id, , name]) => [id, name]));
}

export function buildCaseStudyTemplate(study: CaseStudy, feature?: StudyFeature): DiagramTemplate {
  const handoffs = (feature ? [feature] : study.features).flatMap((item) => item[3]);
  const active = new Set(handoffs.flatMap(([from, to]) => [from, to]));
  const columns = feature ? study.columns.map((column) => column.filter(([id]) => active.has(id))).filter((column) => column.length) : study.columns;
  const rows = Math.max(...columns.map((column) => column.length));
  const nodes = columns.flatMap((column, x) => column.map(([id, type, name], y) =>
    createNode(type, id, name, x * 350, (y + (rows - column.length) / 2) * 180),
  ));
  const links = new Map<string, Connector>();
  for (const [from, to, type, action, direction] of handoffs) {
    const key = JSON.stringify([from, to, type, direction]);
    const existing = links.get(key);
    if (existing) {
      if (!existing.label.split(" / ").includes(action) && existing.label.length + action.length + 3 <= 120) {
        existing.label += " / " + action;
      }
      continue;
    }
    const connector = createConnector(`flow-${links.size + 1}`, from, to, type, action);
    links.set(key, { ...connector, direction: direction ?? connector.direction, dataClassification: "unspecified", retryPolicy: "" });
  }
  const name = feature ? `${study.name} · ${feature[0]}` : `${study.name} reference architecture`;
  const diagram = createDiagram(name, nodes, [...links.values()]);
  diagram.id = `case-study-${study.id}`;
  const origin = `case-study/${study.id}${feature ? `/${study.features.indexOf(feature)}` : ""}`;
  return { id: origin, name, category: study.category, description: feature?.[1] ?? study.summary, diagram: diagramSchema.parse(diagram) };
}

export function caseStudyNotes(study: CaseStudy, feature?: StudyFeature) {
  const names = caseStudyComponentNames(study);
  return [
    `# ${study.name} case study`,
    study.summary,
    caseStudyScope,
    ...(feature ? [feature] : study.features).flatMap(([name, explanation, result, handoffs]) => [
      `## ${name}`, explanation,
      handoffs.map(([from, to, , action], index) => `${index + 1}. ${names.get(from)} → ${names.get(to)}. ${action}.`).join("\n"),
      `**Result**\n\n${result}`,
    ]),
    ...(!feature ? ["## Design highlights", ...caseDesignHighlights(study).map(({ title, mechanism, takeaway, source, inferred }) =>
      `- **${title}** (${inferred ? "Reference design" : "Publicly documented"}). ${mechanism} **Apply it.** ${takeaway}${source ? ` [${source[0]}](${source[1]})` : ""}`,
    )] : []),
    "## Design trade-off", study.tradeoff,
    "## Public sources", study.evidence,
    ...study.sources.map(([title, url]) => `${title}\n${url}`),
  ].join("\n\n");
}
