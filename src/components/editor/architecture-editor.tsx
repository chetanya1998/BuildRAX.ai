"use client";

import { CanvasGuestCredits } from "@/components/ui/guest-credits";
import { PreviewGuides } from "./preview-guides";

import {
  Background,
  BackgroundVariant,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  applyNodeChanges,
  getViewportForBounds,
  type Connection,
  type Edge,
  type NodeChange,
  type ReactFlowInstance,
} from "@xyflow/react";
import {
  ArrowRight,
  Bold,
  BringToFront,
  Bot,
  Boxes,
  Cable,
  CheckSquare,
  Circle,
  Code2,
  Copy,
  Focus,
  Diamond,
  Download,
  Eraser,
  FileText,
  FolderKanban,
  Frame,
  GripVertical,
  Hand,
  History,
  ImagePlus,
  Italic,
  LayoutDashboard,
  List,
  ListOrdered,
  LockKeyhole,
  Map as MapIcon,
  Minus,
  MousePointer2,
  PanelRightClose,
  PenLine,
  Play,
  Pencil,
  Redo2,
  RotateCcw,
  Save,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  SendToBack,
  Sparkles,
  StickyNote,
  Square,
  Type,
  Trash2,
  Underline,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useReducer, useRef, useState } from "react";
import { FreehandPreview, type FreehandPreviewHandle } from "./freehand-preview";
import { ScenarioPanel, type ScenarioFrame } from "./scenario-panel";
import { seedPatternScenarios } from "@/lib/architecture-ir/scenarios";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { componentEvidence, componentNotes, isReferenceDesign, referenceView, viewNames, type ReferenceView, type ReferenceViews } from "@/lib/reference-design/architecture";
import { repositoryImportId } from "@/lib/repository-import/source";
import { ComponentEvidence } from "./component-evidence";
import { arrangeConnectorLabels, ConnectorLabels } from "./connector-labels";
import { Brand } from "@/components/ui/brand";
import { Button, ButtonLink } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { architectureIRFromDiagram, presentationFromDiagram } from "@/lib/architecture-ir/snapshot";
import { componentViewIR, type ArchitectureIR } from "@/lib/architecture-ir/schema";
import type { TraceabilityBundle } from "@/lib/intelligence/schema";
import { catalogByType, categoryMeta, nodeCatalog } from "@/lib/domain/catalog";
import { validateConnection } from "@/lib/domain/compatibility";
import { documentArchitectureIR, reviewArchitectureIR } from "@/lib/ai/provider";
import { architectureIRToMermaid, downloadText, safeFilename } from "@/lib/domain/export";
import { createConnector, createNode } from "@/lib/domain/factory";
import { autoLayout } from "@/lib/domain/layout";
import { diagramSchema, type ChangePlan, type Diagram, type ReviewFinding } from "@/lib/domain/schema";
import { recoveryKey, type RecoveryRecord, type RecoveryScope } from "@/lib/storage/drafts";
import { privateAssetRenderUrl } from "@/lib/storage/asset-references";
import { persistPrivateDocumentImages } from "@/lib/storage/private-assets";
import { EditorRecoveryGate, useEditorRecovery } from "./editor-recovery";
import { canvasInteractionReducer, hasTransientInteraction, initialCanvasInteraction, interactionHint, interactionName, type CanvasPoint, type CanvasTool, type DrawDraft, type PrimitiveTool } from "./canvas-interaction";
import { useCloudSave } from "./use-cloud-save";
import { PrimitiveNode, type PrimitiveFlowNode } from "./primitive-node";
import { SemanticNode, type SemanticFlowNode } from "./semantic-node";
import { SemanticCatalogIcon } from "./semantic-catalog-icon";
import { CanvasMenus } from "./canvas-menus";
import { AgentConnection } from "./agent-connection";
import { detailedDiagram } from "@/lib/domain/detailed-diagram";
import { FlowPreviewPanel } from "./flow-preview-panel";
import type { FlowPreviewStep } from "@/lib/domain/flow-preview";
import styles from "./editor.module.css";
import { InspectorTextField } from "./inspector-text-field";
import { ExplorePanel } from "./explore-panel";
import { emptyExploreFocus, type ExploreFocus } from "@/lib/architecture-ir/explore";
import { captureProductEvent } from "@/lib/analytics/product";
import { insertPattern, insertTemplateGraph } from "@/lib/system-design/artifact";
import type { ProjectReference } from "@/lib/reference-design/library";
import { CanvasProjects } from "./canvas-projects";
import { CanvasAI, type ChatTurn } from "./canvas-ai";
import { ArchitectureActivity } from "@/components/ui/architecture-activity";
import { useAccountUsage } from "@/components/ui/account-usage";
import { applyArchitectureChange } from "@/lib/domain/change-plan";
import type { DesignPattern } from "@/lib/system-design/model";

const PatternInsertPanel = dynamic(() => import("./pattern-insert-panel").then((module) => module.PatternInsertPanel), { ssr: false });

type EditorNode = SemanticFlowNode | PrimitiveFlowNode;
type Panel = "components" | "patterns" | "review" | "docs" | "export" | "history" | "preview" | null;
type VersionSummary = {
  version: number;
  ir_version: number;
  diagram_checksum: string;
  presentation_state: string;
  diagram_state: string;
  ir_state: string;
  created_at: string;
};
type ArrowStyle = "start" | "end" | "both" | "none";
type ArrowTexture = "solid" | "dashed" | "dotted";

function sameSelection(left: string[], right: string[]) {
  return left.length === right.length && left.every((id) => right.includes(id));
}

const drawableTools: PrimitiveTool[] = ["rectangle", "diamond", "frame", "line", "arrow", "text", "freehand"];

// The supplied Figma export contains exact SVG artwork for these AI/ML nodes.
// We crop that local, exported sheet in the catalog instead of linking users out
// to Figma or redrawing its paths.
const figmaIconCrop: Partial<Record<string, { x: number; y: number }>> = {
  "hosted-llm": { x: 148, y: 249 },
  "embedding-model": { x: 556, y: 249 },
  "ai-agent": { x: 1168, y: 249 },
  "retrieval-service": { x: 352, y: 409 },
};

function defaultPrimitiveDimensions(kind: PrimitiveTool) {
  if (kind === "image") return { width: 280, height: 180 };
  if (kind === "text") return { width: 260, height: 56 };
  if (kind === "sticky-note") return { width: 210, height: 155 };
  if (kind === "freehand") return { width: 120, height: 70 };
  if (kind === "frame") return { width: 360, height: 240 };
  if (kind === "line" || kind === "arrow") return { width: 180, height: 20 };
  if (kind === "diamond") return { width: 120, height: 120 };
  return { width: 150, height: 90 };
}

function draftBounds(draft: DrawDraft) {
  const points = draft.kind === "freehand" ? draft.points : [draft.start, draft.current];
  const minX = Math.min(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxX = Math.max(...points.map((point) => point.x));
  const maxY = Math.max(...points.map((point) => point.y));
  const fallback = draft.lockAspect ? { width: 120, height: 120 } : defaultPrimitiveDimensions(draft.kind);
  const moved = draft.kind === "freehand" || Math.abs(draft.current.x - draft.start.x) > 5 || Math.abs(draft.current.y - draft.start.y) > 5;
  const rawWidth = maxX - minX;
  const rawHeight = maxY - minY;
  const side = Math.max(rawWidth, rawHeight);
  const constrained = draft.lockAspect ? { width: side, height: side } : { width: rawWidth, height: rawHeight };
  return {
    position: moved ? { x: minX, y: minY } : draft.start,
    dimensions: moved ? { width: Math.max(draft.kind === "line" || draft.kind === "arrow" ? 80 : 40, constrained.width), height: Math.max(draft.kind === "line" || draft.kind === "arrow" ? 20 : 28, constrained.height) } : fallback,
  };
}

function overlaps(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }, padding = 32) {
  return a.x < b.x + b.width + padding && a.x + a.width + padding > b.x && a.y < b.y + b.height + padding && a.y + a.height + padding > b.y;
}

function nextOpenPosition(diagram: Diagram, preferred: CanvasPoint) {
  const size = { width: 220, height: 112 };
  const occupied = [
    ...diagram.nodes.map((node) => ({ x: node.position.x, y: node.position.y, width: node.dimensions.width, height: node.dimensions.height })),
    ...diagram.primitives.map((item) => ({ x: item.position.x, y: item.position.y, width: item.dimensions.width, height: item.dimensions.height })),
  ];

  for (let ring = 0; ring < 12; ring += 1) {
    const offset = ring * 48;
    const candidates = ring === 0 ? [preferred] : [
      { x: preferred.x + offset, y: preferred.y }, { x: preferred.x, y: preferred.y + offset },
      { x: preferred.x - offset, y: preferred.y }, { x: preferred.x, y: preferred.y - offset },
      { x: preferred.x + offset, y: preferred.y + offset }, { x: preferred.x - offset, y: preferred.y + offset },
    ];
    const available = candidates.find((position) => !occupied.some((item) => overlaps({ ...position, ...size }, item)));
    if (available) return available;
  }

  return { x: preferred.x + diagram.nodes.length * 48, y: preferred.y + diagram.nodes.length * 48 };
}

const nodeTypes = { semantic: SemanticNode, primitive: PrimitiveNode };

function flowNodes(
  diagram: Diagram,
  onResize: (id: string, width: number, height: number) => void,
  onTextEditStart: () => void,
  onTextChange: (id: string, text: string) => void,
  onTextEditEnd: () => void,
  onTextEditCancel: () => void,
  editingTextId: string | null,
  onTextEditActivate: (id: string) => void,
  connectorMode: boolean,
  preview: DrawDraft | null,
  selectedIds: string[],
  renamingNodeId: string | null,
  onRenameStart: () => void,
  onNodeNameChange: (id: string, name: string) => void,
  onRenameEnd: () => void,
  onRenameCancel: () => void,
  connectionSourceId: string | null,
): EditorNode[] {
  const selected = new Set(selectedIds);
  const connectionSource = connectionSourceId ? diagram.nodes.find((component) => component.id === connectionSourceId) : undefined;
  const semantic: SemanticFlowNode[] = diagram.nodes.map((component, index) => {
    const connectionState = !connectionSource
      ? undefined
      : component.id === connectionSource.id
        ? "source" as const
        : validateConnection(connectionSource, component).valid ? "valid" as const : "invalid" as const;
    return { id: component.id, type: "semantic", position: component.position, selected: selected.has(component.id), zIndex: typeof component.metadata.zIndex === "number" ? component.metadata.zIndex : index, data: { component, showConnectors: connectorMode, connectionState, onResize: (width, height) => onResize(component.id, width, height), isRenaming: component.id === renamingNodeId, onRenameStart, onNameChange: (name) => onNodeNameChange(component.id, name), onRenameEnd, onRenameCancel }, width: component.dimensions.width, height: component.dimensions.height };
  });
  const primitives: PrimitiveFlowNode[] = diagram.primitives.map((primitive, index) => ({ id: primitive.id, type: "primitive", position: primitive.position, selected: selected.has(primitive.id), zIndex: Number(primitive.style.zIndex ?? diagram.nodes.length + index), data: { primitive, onResize: (width, height) => onResize(primitive.id, width, height), isEditing: editingTextId === primitive.id, onTextEditActivate: () => onTextEditActivate(primitive.id), onTextEditStart, onTextChange: (text) => onTextChange(primitive.id, text), onTextEditEnd, onTextEditCancel }, width: primitive.dimensions.width, height: primitive.dimensions.height }));
  if (preview) {
    const bounds = draftBounds(preview);
    const relativePoints = preview.points.map((point) => ({ x: point.x - bounds.position.x, y: point.y - bounds.position.y }));
    primitives.push({
      id: "drawing-preview",
      type: "primitive",
      position: bounds.position,
      width: bounds.dimensions.width,
      height: bounds.dimensions.height,
      draggable: false,
      selectable: false,
      data: { primitive: { id: "drawing-preview", kind: preview.kind, position: bounds.position, dimensions: bounds.dimensions, text: "", style: preview.kind === "freehand" ? { points: JSON.stringify(relativePoints) } : { preview: "true", ...preview.style } } },
    });
  }
  return [...semantic, ...primitives];
}

function flowEdges(diagram: Diagram, selectedId: string | null, connectionPreview?: { source: string; target: string; valid: boolean }): Edge[] {
  const edges: Edge[] = diagram.connectors.map((connector) => ({
    id: connector.id,
    source: connector.source,
    target: connector.target,
    sourceHandle: connector.sourcePort,
    targetHandle: connector.targetPort,
    ariaLabel: connector.label || connector.type,
    type: connector.routing === "straight" ? "straight" : connector.routing === "curved" ? "default" : "smoothstep",
    animated: connector.type === "event-stream",
    selected: connector.id === selectedId,
    style: { stroke: "#8b9098", strokeWidth: 1.5, strokeDasharray: connector.style === "dashed" ? "6 5" : connector.style === "dotted" ? "1 6" : undefined, strokeLinecap: connector.style === "dotted" ? "round" : undefined },
    markerStart: connector.direction === "bidirectional" ? { type: MarkerType.ArrowClosed, color: "#8b9098", width: 14, height: 14 } : undefined,
    markerEnd: connector.type === "control-plane" ? undefined : { type: MarkerType.ArrowClosed, color: "#8b9098", width: 14, height: 14 },
  }));
  if (connectionPreview) edges.push({
    id: "connection-preview",
    source: connectionPreview.source,
    target: connectionPreview.target,
    sourceHandle: "out",
    targetHandle: "in",
    type: "smoothstep",
    animated: connectionPreview.valid,
    selectable: false,
    focusable: false,
    style: { stroke: connectionPreview.valid ? "var(--success)" : "var(--danger)", strokeWidth: 2, strokeDasharray: connectionPreview.valid ? "5 4" : "2 5" },
    markerEnd: { type: MarkerType.ArrowClosed, color: connectionPreview.valid ? "var(--success)" : "var(--danger)", width: 14, height: 14 },
  });
  return edges;
}

function bump(diagram: Diagram): Diagram {
  return { ...diagram, version: diagram.version + 1, updatedAt: new Date().toISOString() };
}

function inlineMarkdown(value: string) {
  return value.split(/(\[[^\]\n]+\]\(https:\/\/(?:github\.com|gitlab\.com|bitbucket\.org)\/[^\s)]+\)|\*\*[^*]+\*\*|_[^_]+_|`[^`]+`)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith("[") && part.includes("](https://")) {
      const end = part.indexOf("](https://");
      const href = part.slice(end + 2, -1);
      if (/^https:\/\/(github\.com|gitlab\.com|bitbucket\.org)\//.test(href))
        return <a key={index} href={href} target="_blank" rel="noopener noreferrer">{part.slice(1,end)}</a>;
    }
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("_") && part.endsWith("_")) return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    return part;
  });
}

function MermaidPreview({ source }: { source: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reactId = useId();
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function render() {
      try {
        const { default: mermaid } = await import("mermaid");
        mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "base", themeVariables: { background: "transparent", primaryColor: "#e9efff", primaryTextColor: "#131722", primaryBorderColor: "#4f7cff", lineColor: "#6d7480", secondaryColor: "#f4f6fb", tertiaryColor: "#ffffff" } });
        const result = await mermaid.render(`buildrax-${reactId.replace(/:/g, "")}`, source);
        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = result.svg;
          setError("");
        }
      } catch {
        if (!cancelled) setError("This Mermaid block has a syntax issue. Edit the source and try again.");
      }
    }
    void render();
    return () => { cancelled = true; };
  }, [reactId, source]);

  return <figure className={styles.mermaidPreview}><figcaption>Mermaid diagram · rendered from editable DSL</figcaption><div ref={containerRef} className={styles.mermaidRendered} aria-label="Rendered Mermaid diagram" />{error && <p className={styles.mermaidError}>{error}</p>}<details><summary>View Mermaid source</summary><pre>{source}</pre></details></figure>;
}

function documentBlocks(markdown: string, diagram?: Diagram, onFocusNode: (id: string) => void = () => {}) {
  return markdown.trim().split(/\n{2,}/).filter(Boolean).map((block, index) => {
    if (block.startsWith(":::buildrax-canvas") && diagram) return <section className={styles.liveEmbed} key={index}><div><strong>Live canvas</strong><span>Version {diagram.version} · stays in sync</span></div><p>{diagram.nodes.length} components · {diagram.connectors.length} typed connections</p><div className={styles.embedNodes}>{diagram.nodes.slice(0, 8).map((node) => <button key={node.id} onClick={() => onFocusNode(node.id)}>{node.name}</button>)}</div></section>;
    if (block.startsWith(":::buildrax-node")) {
      const nodeId = block.split("\n")[1]?.trim();
      const node = diagram?.nodes.find((item) => item.id === nodeId);
      return node ? <button className={styles.nodeReference} key={index} onClick={() => onFocusNode(node.id)}>↗ Canvas node: {node.name}</button> : null;
    }
    if (block.startsWith("```")) {
      const [first, ...rest] = block.split("\n");
      const language = first.slice(3) || "text";
      const source = rest.filter((line) => line !== "```").join("\n");
      if (language === "mermaid") return <MermaidPreview key={index} source={source} />;
      return <pre className={styles.codeBlock} key={index}><code data-language={language}>{source}</code></pre>;
    }
    if (block.startsWith("# ")) return <h1 key={index}>{inlineMarkdown(block.slice(2))}</h1>;
    if (block.startsWith("## ")) return <h2 key={index}>{inlineMarkdown(block.slice(3))}</h2>;
    if (block.startsWith("### ")) return <h3 key={index}>{inlineMarkdown(block.slice(4))}</h3>;
    const lines = block.split("\n");
    if (lines.every((line) => /^\|/.test(line))) {
      const rows = lines.filter((line) => !/^\|?\s*:?-{3,}/.test(line)).map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
      return <div className={styles.markdownTableWrap} key={index}><table className={styles.markdownTable}><thead><tr>{(rows[0] ?? []).map((cell, cellIndex) => <th key={cellIndex}>{inlineMarkdown(cell)}</th>)}</tr></thead><tbody>{rows.slice(1).map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{inlineMarkdown(cell)}</td>)}</tr>)}</tbody></table></div>;
    }
    if (lines.every((line) => /^[-*] \[.\] /.test(line))) return <ul className={styles.taskList} key={index}>{lines.map((line, itemIndex) => <li key={itemIndex}><input type="checkbox" checked={line.slice(3, 4).toLowerCase() === "x"} readOnly />{inlineMarkdown(line.slice(6))}</li>)}</ul>;
    if (lines.every((line) => /^[-*] /.test(line))) return <ul key={index}>{lines.map((line, itemIndex) => <li key={itemIndex}>{inlineMarkdown(line.slice(2))}</li>)}</ul>;
    if (lines.every((line) => /^\d+\. /.test(line))) return <ol key={index}>{lines.map((line, itemIndex) => <li key={itemIndex}>{inlineMarkdown(line.replace(/^\d+\. /, ""))}</li>)}</ol>;
    if (lines.every((line) => /^> /.test(line))) return <blockquote key={index}>{lines.map((line) => line.slice(2)).join(" ")}</blockquote>;
    if (block === "---") return <hr key={index} />;
    const image = block.match(/^!\[([^\]]*)\]\((data:image\/[\w+.-]+;base64,[^)]+|buildrax-private-asset:[^)]+)\)$/);
    // eslint-disable-next-line @next/next/no-img-element -- document embeds are local data URLs, not remote content.
    if (image) return <img className={styles.documentImage} key={index} src={privateAssetRenderUrl(image[2])} alt={image[1] || "Document upload"} />;
    return <p key={index}>{inlineMarkdown(block)}</p>;
  });
}

type ProjectOption = { id: string; name: string };
type DocumentSource = "user-edit" | "ai-generated" | "guest-migration" | "legacy";
type DocumentCloudState = "saved" | "pending" | "saving" | "conflict" | "error";
type PreviewPosition = {walk:string;edge?:string;index:number;playing:boolean};
type EditorProps = { startedBlank?: boolean; highLevelNodes?: Diagram["nodes"]; startFeatures?:boolean; resumeWalk?:PreviewPosition; rememberWalk?:(position:PreviewPosition)=>void; workflowGraph?: ArchitectureIR["componentDesign"]; componentFirst?: boolean; onView?: (view: ReferenceView, preview: boolean) => void; initialDiagram: Diagram; initialIR?: ArchitectureIR; initialTraceability?: TraceabilityBundle; initialIrVersion?: number; initialDocument?: string; initialDocumentVersion?: number; initialDocumentSource?: DocumentSource; readOnly?: boolean; persisted?: boolean; projectId?: string; projectOptions?: ProjectOption[]; recoveryScope?: RecoveryScope; initialRecovery?: RecoveryRecord; recoveredUnsynced?: boolean; startPreview?: boolean; referenceViews?: ReferenceViews; pendingReference?: ProjectReference };

function ArchitectureEditorInner({ highLevelNodes, startFeatures, resumeWalk, rememberWalk, workflowGraph, onView, componentFirst, initialDiagram, initialIR, initialTraceability, initialIrVersion = 0, initialDocument = "", initialDocumentVersion = 0, initialDocumentSource = "legacy", readOnly: accessReadOnly = false, persisted = false, projectId, projectOptions = [], initialRecovery, recoveredUnsynced = false, startPreview = false, referenceViews, pendingReference }: EditorProps) {
  const router = useRouter();
  const [switchingReference, setSwitchingReference] = useState<ReferenceView>();
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [dismissedClone, setDismissedClone] = useState<string>();
  const [cloneError, setCloneError] = useState("");
  const [cloning, setCloning] = useState(false);
  const [referenceError, setReferenceError] = useState("");
  const [panel, setPanel] = useState<Panel>(startPreview && initialDiagram.nodes.length ? "preview" : null);
  const [featureMode,setFeatureMode] = useState(Boolean(startPreview && (resumeWalk ? resumeWalk.walk : startFeatures)));
  const [previewStep, setPreviewStep] = useState<FlowPreviewStep | null>(null);
  const [previewSpeed, setPreviewSpeed] = useState(1);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const previewMaskId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [previewFloating, setPreviewFloating] = useState(false);
  const [previewWhole, setPreviewWhole] = useState(false);
  const previewCamera = useRef<object | null>(null);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const previewOpen = panel === "preview";
  const [exploring, setExploring] = useState(false);
  const [exploreFocus, setExploreFocus] = useState<ExploreFocus>(emptyExploreFocus);
  const [showScenarios, setShowScenarios] = useState(false);
  const [scenarioFrame, setScenarioFrame] = useState<ScenarioFrame | null>(null);
  const scenarioPreview = useRef(false);
  const readOnly = accessReadOnly || previewOpen || exploring || Boolean(scenarioFrame?.step);
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const [diagram, setDiagram] = useState(() => diagramSchema.parse(initialDiagram));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [interaction, dispatchInteraction] = useReducer(canvasInteractionReducer, initialCanvasInteraction);
  const { tool, drawDraft, pendingComponentType, editingTextId, renamingNodeId, pendingConnectionSourceId } = interaction;
  const freehandPreview = useRef<FreehandPreviewHandle>(null);
  const strokePointer = useRef<number | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [past, setPast] = useState<Diagram[]>([]);
  const [future, setFuture] = useState<Diagram[]>([]);
  const [dragSnapshot, setDragSnapshot] = useState<Diagram | null>(null);
  const [instance, setInstance] = useState<ReactFlowInstance<EditorNode, Edge> | null>(null);
  const [zoom, setZoom] = useState(100);
  const [reviews, setReviews] = useState<ReviewFinding[]>([]);
  const recoveredDocument = initialRecovery?.document ?? initialDocument;
  const [docs, setDocs] = useState(() => recoveredDocument || (accessReadOnly && initialIR ? documentArchitectureIR(initialIR, Math.max(1, initialIrVersion), initialDiagram.version) : ""));
  const [documentVersion, setDocumentVersion] = useState(initialDocumentVersion);
  const [documentCloudState, setDocumentCloudState] = useState<DocumentCloudState>(persisted && recoveredDocument !== initialDocument ? "pending" : "saved");
  const [versions, setVersions] = useState<VersionSummary[]>([]);
  const [documentMode, setDocumentMode] = useState<"edit" | "preview">("preview");
  const [documentView, setDocumentView] = useState<"document" | "both">("both");
  const [documentPrompt, setDocumentPrompt] = useState("");
  const [loadingPanel, setLoadingPanel] = useState(false);
  const [showSaveGate, setShowSaveGate] = useState(false);
  const [command, setCommand] = useState("");
  const [changePlan, setChangePlan] = useState<ChangePlan | null>(null);
  const [message, setMessage] = useState("");
  const [aiExpanded, setAiExpanded] = useState(false);
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [chatBusy, setChatBusy] = useState(false);
  const chatRequest = useRef(false);
  const changeBase = useRef<string | undefined>(undefined);
  const { balance, refresh: refreshCredits } = useAccountUsage(aiExpanded);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [renderNodes, setRenderNodes] = useState<EditorNode[]>([]);
  const [arrowStyle, setArrowStyle] = useState<ArrowStyle>("end");
  const [arrowTexture, setArrowTexture] = useState<ArrowTexture>("solid");
  const [connectionHoverTargetId, setConnectionHoverTargetId] = useState<string | null>(null);
  const [quickInsertPosition, setQuickInsertPosition] = useState<CanvasPoint | null>(null);
  const [shareLink, setShareLink] = useState<{ id: string; url: string } | null>(null);
  const [showMiniMap, setShowMiniMap] = useState(true);
  const [componentDetached, setComponentDetached] = useState(false);
  const [componentPalettePosition, setComponentPalettePosition] = useState({ x: 86, y: 78 });
  const [draggingComponentPalette, setDraggingComponentPalette] = useState(false);
  const latest = useRef(diagram);
  const canvasBoundsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasBoundsRef.current;
    if (!canvas || !instance) return;
    let previous = { width: canvas.clientWidth, height: canvas.clientHeight };
    let frame = 0;
    const observer = new ResizeObserver(() => {
      const next = { width: canvas.clientWidth, height: canvas.clientHeight };
      if (next.width === previous.width && next.height === previous.height) return;
      previous = next;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (next.width > 0 && next.height > 0) void instance.fitView({ padding: .2, duration: 0, minZoom: .05, maxZoom: 1 });
      });
    });
    observer.observe(canvas);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [instance]);
  const selectedNodeIdsRef = useRef<string[]>(selectedNodeIds);
  const irBase = useRef<ArchitectureIR>(initialIR ?? architectureIRFromDiagram(initialDiagram));
  const traceabilityBase = useRef<TraceabilityBundle | undefined>(initialRecovery?.architecture.traceability ?? initialTraceability);
  const irVersion = useRef(initialIrVersion);
  const textEditSnapshot = useRef<Diagram | null>(null);
  const ignoreNextPaneClick = useRef(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const componentSearchRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLTextAreaElement>(null);
  const documentImageInputRef = useRef<HTMLInputElement>(null);
  const componentPaletteDrag = useRef<{ offsetX: number; offsetY: number } | null>(null);
  const latestDocs = useRef(docs);
  const documentVersionRef = useRef(initialDocumentVersion);
  const lastSavedDocument = useRef(initialDocument);
  const documentSource = useRef<"user-edit" | "ai-generated">(initialDocumentSource === "ai-generated" ? "ai-generated" : "user-edit");
  const documentSaveInFlight = useRef(false);
  latest.current = diagram;
  latestDocs.current = docs;
  selectedNodeIdsRef.current = selectedNodeIds;
  const localRecovery = useEditorRecovery({ initial: initialRecovery, diagram, document: docs, getIR: () => irBase.current, getIrVersion: () => Math.max(1, irVersion.current), enabled: !accessReadOnly });
  const cloudSave = useCloudSave({
    enabled: persisted && !accessReadOnly,
    diagram,
    recovery: initialRecovery,
    recoveredUnsynced,
    getIR: () => irBase.current,
    getTraceability: () => traceabilityBase.current,
    getIrVersion: () => irVersion.current,
    applySuccess: (request, result) => {
      irBase.current = result.ir;
      traceabilityBase.current = result.traceability;
      irVersion.current = result.irVersion;
      setDiagram((current) => ({
        ...current,
        version: result.version,
        updatedAt: result.diagram.updatedAt,
        primitives: current.primitives.map((primitive) => {
          const source = request.value.diagram.primitives.find((item) => item.id === primitive.id);
          const saved = result.diagram.primitives.find((item) => item.id === primitive.id);
          return saved?.kind === "image" && primitive.style.src === source?.style.src ? { ...primitive, style: { ...primitive.style, src: saved.style.src } } : primitive;
        }),
      }));
    },
  });

  const saveDocument = useCallback(async () => {
    if (!persisted || readOnly || documentSaveInFlight.current) return;
    if (cloudSave.state !== "saved") {
      setDocumentCloudState("pending");
      return;
    }
    const markdownAtStart = latestDocs.current;
    if (markdownAtStart === lastSavedDocument.current) {
      setDocumentCloudState("saved");
      return;
    }
    documentSaveInFlight.current = true;
    setDocumentCloudState("saving");
    try {
      const persistedMarkdown = await persistPrivateDocumentImages({ diagramId: latest.current.id }, markdownAtStart);
      const response = await fetch(`/api/v1/diagrams/${latest.current.id}/document`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: crypto.randomUUID(),
          baseDocumentVersion: documentVersionRef.current,
          diagramVersion: latest.current.version,
          irVersion: Math.max(1, irVersion.current),
          markdown: persistedMarkdown,
          source: documentSource.current,
        }),
      });
      const body = await response.json();
      if (response.status === 409) {
        setDocumentCloudState("conflict");
        setMessage(`Document changed elsewhere (cloud version ${body.authoritative?.documentVersion ?? "unknown"}). Your local draft is preserved.`);
        return;
      }
      if (!response.ok) throw new Error(body.error ?? "Document could not be saved.");
      documentVersionRef.current = body.document.version;
      setDocumentVersion(body.document.version);
      lastSavedDocument.current = persistedMarkdown;
      setDocs((current) => current === markdownAtStart ? persistedMarkdown : current);
      setDocumentCloudState(latestDocs.current === markdownAtStart ? "saved" : "pending");
      setMessage(`Document saved as version ${body.document.version}.`);
    } catch (error) {
      setDocumentCloudState("error");
      setMessage(error instanceof Error ? error.message : "Document could not be saved.");
    } finally {
      documentSaveInFlight.current = false;
    }
  }, [cloudSave.state, persisted, readOnly]);

  useEffect(() => {
    if (!persisted || readOnly) return;
    if (docs === lastSavedDocument.current) {
      if (!documentSaveInFlight.current) setDocumentCloudState("saved");
      return;
    }
    setDocumentCloudState((current) => current === "conflict" ? current : "pending");
    const timer = window.setTimeout(() => void saveDocument(), 5_000);
    return () => window.clearTimeout(timer);
  }, [docs, persisted, readOnly, saveDocument]);

  const selectedNode = diagram.nodes.find((node) => node.id === selectedId);
  const selectedConnector = diagram.connectors.find((connector) => connector.id === selectedId);
  const selectedPrimitive = diagram.primitives.find((item) => item.id === selectedId);
  const filteredCatalog = nodeCatalog.filter((item) => (category === "all" || item.category === category) && `${item.name} ${item.description} ${item.semanticType} ${item.shortCode} ${item.defaultProtocols.join(" ")}`.toLowerCase().includes(search.trim().toLowerCase()));
  const categoryKeys = Object.keys(categoryMeta) as Array<keyof typeof categoryMeta>;
  const componentGroups = categoryKeys
    .filter((key) => category === "all" || key === category)
    .map((key) => ({ key, items: filteredCatalog.filter((item) => item.category === key) }))
    .filter((group) => group.items.length > 0);
  const pendingComponent = pendingComponentType ? catalogByType.get(pendingComponentType) : undefined;
  const quickInsertSource = pendingConnectionSourceId ? diagram.nodes.find((item) => item.id === pendingConnectionSourceId) : undefined;
  const toolHint = interactionHint(interaction, pendingComponent?.name);
  const slashMatch = docs.match(/(?:^|\s)\/([a-z]*)$/i);
  const slashQuery = slashMatch?.[1]?.toLowerCase() ?? "";
  const semanticMermaid = useMemo(() => architectureIRToMermaid(architectureIRFromDiagram(diagram, irBase.current)), [diagram]);
  const exploreIR = useMemo(() => exploring ? architectureIRFromDiagram(diagram, irBase.current) : null, [diagram, exploring]);
  const scenarioIR = useMemo(() => showScenarios ? architectureIRFromDiagram(diagram, irBase.current) : null, [diagram, showScenarios]);
  const activeFocus = scenarioFrame?.step ? scenarioFrame.focus : exploreFocus;
  const focused = (exploring || Boolean(scenarioFrame?.step)) && Boolean(activeFocus.componentIds.length || activeFocus.flowIds.length);
  const visibleNodes = useMemo(() => focused ? renderNodes.map((node) => ({ ...node, style: { ...node.style, opacity: !activeFocus.componentIds.includes(node.id) ? .25 : 1 } })) : renderNodes, [renderNodes, focused, activeFocus.componentIds]);

  function toggleExplore() {
    if (showScenarios || hasTransientInteraction(interaction) || loadingPanel || dragSnapshot) return;
    dispatchInteraction({ type: "activate-tool", tool: "select" });
    setPanel(null); setInspectorOpen(false); setAiExpanded(false); setExploreFocus(emptyExploreFocus());
    setExploring((current) => !current);
  }

  function focusExplore(focus: ExploreFocus, id?: string) {
    setExploreFocus(focus);
    selectOnly(id ?? null);
    if (focus.componentIds.length) void instance?.fitView({ nodes: focus.componentIds.map((id) => ({ id })), padding: .3, maxZoom: 1, duration: 0 });
  }

  const selectOnly = useCallback((id: string | null) => {
    setSelectedId(id);
    const ids = id && (latest.current.nodes.some((node) => node.id === id) || latest.current.primitives.some((item) => item.id === id)) ? [id] : [];
    selectedNodeIdsRef.current = ids;
    setSelectedNodeIds(ids);
  }, []);

  const activateTool = useCallback((nextTool: CanvasTool) => {
    setConnectionHoverTargetId(null);
    dispatchInteraction({ type: "activate-tool", tool: nextTool });
  }, []);

  const commit = useCallback((next: Diagram | ((current: Diagram) => Diagram)) => {
    if (readOnlyRef.current) return;
    const current = latest.current;
    const resolved = typeof next === "function" ? next(current) : next;
    const validated = diagramSchema.parse(persisted ? { ...resolved, updatedAt: new Date().toISOString() } : bump(resolved));
    // Keep history writes outside the state updater: React may replay an
    // updater, which otherwise records the same command more than once.
    setPast((items) => [...items.slice(-49), current]);
    setFuture([]);
    latest.current = validated;
    setDiagram(validated);
  }, [persisted]);

  const resizeItem = useCallback((id: string, width: number, height: number) => {
    if (readOnly) return;
    commit((current) => ({
      ...current,
      nodes: current.nodes.map((node) => node.id === id ? { ...node, dimensions: { width: Math.round(width), height: Math.round(height) } } : node),
      primitives: current.primitives.map((item) => item.id === id ? { ...item, dimensions: { width: Math.round(width), height: Math.round(height) } } : item),
    }));
  }, [commit, readOnly]);

  const beginPrimitiveTextEdit = useCallback(() => {
    if (!readOnly && !textEditSnapshot.current) textEditSnapshot.current = structuredClone(latest.current);
  }, [readOnly]);

  const activatePrimitiveTextEdit = useCallback((id: string) => {
    if (readOnly) return;
    selectOnly(id);
    setInspectorOpen(false);
    dispatchInteraction({ type: "begin-text-edit", id });
  }, [readOnly, selectOnly]);

  const updatePrimitiveText = useCallback((id: string, text: string) => {
    if (readOnly) return;
    setDiagram((current) => ({ ...current, primitives: current.primitives.map((item) => item.id === id ? { ...item, text } : item) }));
  }, [readOnly]);

  const finishPrimitiveTextEdit = useCallback(() => {
    const snapshot = textEditSnapshot.current;
    dispatchInteraction({ type: "finish-text-edit" });
    if (readOnly || !snapshot) return;
    textEditSnapshot.current = null;
    setPast((items) => [...items.slice(-49), snapshot]);
    setFuture([]);
    setDiagram((current) => diagramSchema.parse(persisted ? { ...current, updatedAt: new Date().toISOString() } : bump(current)));
  }, [persisted, readOnly]);

  const cancelPrimitiveTextEdit = useCallback(() => {
    const snapshot = textEditSnapshot.current;
    dispatchInteraction({ type: "finish-text-edit" });
    if (!snapshot) return;
    textEditSnapshot.current = null;
    setDiagram(snapshot);
  }, []);

  const beginNodeRename = useCallback(() => {
    if (!readOnly && !textEditSnapshot.current) textEditSnapshot.current = structuredClone(latest.current);
  }, [readOnly]);

  const updateNodeName = useCallback((id: string, name: string) => {
    if (readOnly) return;
    setDiagram((current) => ({ ...current, nodes: current.nodes.map((node) => node.id === id ? { ...node, name } : node) }));
  }, [readOnly]);

  const finishNodeRename = useCallback(() => {
    const snapshot = textEditSnapshot.current;
    dispatchInteraction({ type: "finish-node-rename" });
    if (readOnly || !snapshot) return;
    textEditSnapshot.current = null;
    setPast((items) => [...items.slice(-49), snapshot]);
    setFuture([]);
    setDiagram((current) => diagramSchema.parse(persisted ? { ...current, updatedAt: new Date().toISOString() } : bump(current)));
  }, [persisted, readOnly]);

  const cancelNodeRename = useCallback(() => {
    const snapshot = textEditSnapshot.current;
    dispatchInteraction({ type: "finish-node-rename" });
    if (!snapshot) return;
    textEditSnapshot.current = null;
    setDiagram(snapshot);
  }, []);

  const shapeDraft = drawDraft?.kind === "freehand" ? null : drawDraft;
  const modelNodes = useMemo(() => flowNodes(diagram, resizeItem, beginPrimitiveTextEdit, updatePrimitiveText, finishPrimitiveTextEdit, cancelPrimitiveTextEdit, editingTextId, activatePrimitiveTextEdit, !readOnly, shapeDraft, selectedNodeIds, renamingNodeId, beginNodeRename, updateNodeName, finishNodeRename, cancelNodeRename, pendingConnectionSourceId), [diagram, resizeItem, beginPrimitiveTextEdit, updatePrimitiveText, finishPrimitiveTextEdit, cancelPrimitiveTextEdit, editingTextId, activatePrimitiveTextEdit, readOnly, shapeDraft, selectedNodeIds, renamingNodeId, beginNodeRename, updateNodeName, finishNodeRename, cancelNodeRename, pendingConnectionSourceId]);
  const connectionPreview = useMemo(() => {
    if (!pendingConnectionSourceId || !connectionHoverTargetId || pendingConnectionSourceId === connectionHoverTargetId) return undefined;
    const source = diagram.nodes.find((node) => node.id === pendingConnectionSourceId);
    const target = diagram.nodes.find((node) => node.id === connectionHoverTargetId);
    return source && target ? { source: source.id, target: target.id, valid: validateConnection(source, target).valid } : undefined;
  }, [connectionHoverTargetId, diagram.nodes, pendingConnectionSourceId]);
  const edges = useMemo(() => flowEdges(diagram, selectedId, connectionPreview), [connectionPreview, diagram, selectedId]);
  const draggingNodes = dragSnapshot ? renderNodes : undefined;
  const { nodes: canvasNodes, connectors: canvasConnectors, primitives: canvasPrimitives } = diagram;
  const connectorLabels = useMemo(() => {
    const moved = draggingNodes && new Map(draggingNodes.map(({ id, position }) => [id, position]));
    return arrangeConnectorLabels(
      moved ? canvasNodes.map((node) => ({ ...node, position: moved.get(node.id) ?? node.position })) : canvasNodes,
      canvasConnectors,
      moved ? canvasPrimitives.map((node) => ({ ...node, position: moved.get(node.id) ?? node.position })) : canvasPrimitives,
    );
  }, [canvasNodes, canvasConnectors, canvasPrimitives, draggingNodes]);
  const fitCanvasContents = useCallback((duration: number, zoomLimit = 1, padding = .18) => {
    const canvas = canvasBoundsRef.current;
    if (!instance || !canvas) return;
    if (!connectorLabels.length) return instance.fitView({ padding, maxZoom: zoomLimit, duration });
    const rectangles = [
      ...diagram.nodes.map(({ position, dimensions }) => ({ ...position, ...dimensions })),
      ...diagram.primitives.map(({ position, dimensions }) => ({ ...position, ...dimensions })),
      ...connectorLabels.map(({ point, width, height }) => ({ x: point.x - width / 2, y: point.y - height / 2, width, height })),
    ];
    const x = Math.min(...rectangles.map((box) => box.x));
    const y = Math.min(...rectangles.map((box) => box.y));
    const width = Math.max(...rectangles.map((box) => box.x + box.width)) - x;
    const height = Math.max(...rectangles.map((box) => box.y + box.height)) - y;
    const viewport = getViewportForBounds({ x, y, width, height }, canvas.clientWidth, canvas.clientHeight, .15, zoomLimit, padding);
    return instance.setViewport(viewport, { duration });
  }, [connectorLabels, diagram.nodes, diagram.primitives, instance]);
  const initialCanvasFit = useRef(false);
  useEffect(() => {
    if (!instance || initialCanvasFit.current) return;
    initialCanvasFit.current = true;
    if (!initialRecovery?.revision && !previewOpen && connectorLabels.length) void fitCanvasContents(0);
  }, [instance, initialRecovery?.revision, previewOpen, connectorLabels.length, fitCanvasContents]);
  const visibleEdges = useMemo(() => focused ? edges.map((edge) => ({ ...edge, animated: false, style: { ...edge.style, opacity: !activeFocus.flowIds.includes(edge.id) ? .2 : 1, strokeWidth: activeFocus.flowIds.includes(edge.id) ? 4 : edge.style?.strokeWidth } })) : edges, [edges, focused, activeFocus.flowIds]);
  const activeArc = previewOpen ? previewStep?.arc : undefined;
  const activeTo = previewOpen ? previewStep?.to.id : undefined;
  const activeFrom = activeArc?.from.id;
  const previewEdges = useMemo(() => {
    const base = visibleEdges;
    if (!previewOpen) return base;
    return base.map((edge) => edge.id === activeArc?.connector.id
      ? { ...edge, animated: previewPlaying, className: activeArc.reverse ? styles.previewEdgeReverse : undefined, style: { ...edge.style, stroke: "var(--accent)", strokeWidth: 3, strokeDasharray: "7 7", animationDuration: `${0.7 / previewSpeed}s`, mask: `url(#${previewMaskId})` } }
      : { ...edge, animated: false });
  }, [visibleEdges, previewOpen, activeArc, previewPlaying, previewSpeed, previewMaskId]);
  const maskBoxes = activeArc ? [
    ...canvasNodes.map(({ position, dimensions }) => ({ ...position, ...dimensions })),
    ...connectorLabels.map(({ point, width, height }) => ({ x: point.x - width / 2, y: point.y - height / 2, width, height })),
  ] : [];
  const maskPadding = 1000;
  const maskBounds = maskBoxes.length ? {
    x: Math.min(...maskBoxes.map(({ x }) => x)) - maskPadding,
    y: Math.min(...maskBoxes.map(({ y }) => y)) - maskPadding,
    width: Math.max(...maskBoxes.map(({ x, width }) => x + width)) - Math.min(...maskBoxes.map(({ x }) => x)) + 2 * maskPadding,
    height: Math.max(...maskBoxes.map(({ y, height }) => y + height)) - Math.min(...maskBoxes.map(({ y }) => y)) + 2 * maskPadding,
  } : undefined;
  const previewNodes = useMemo(() => activeTo
    ? visibleNodes.map((node) => node.id === activeTo || node.id === activeFrom ? { ...node, className: styles.previewNode+" "+(node.id===activeFrom ? styles.sending : styles.receiving) } : node)
    : visibleNodes, [visibleNodes, activeTo, activeFrom]);

  useEffect(() => {
    if (!previewOpen || !instance) return;
    const prior = instance.getViewport();
    const session = {};
    previewCamera.current = session;
    return () => {
      void instance.setViewport(prior, { duration: 0 }).finally(() => {
        if (previewCamera.current === session) previewCamera.current = null;
      });
    };
  }, [previewOpen, instance]);

  useEffect(() => {
    if (!instance || !previewOpen) return;
    let frame = requestAnimationFrame(() => {
      // The diagram viewport is resized when the panel docks or undocks.
      frame = requestAnimationFrame(() => {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const nodes = !previewWhole && activeTo ? (activeFrom ? [{ id: activeFrom }, { id: activeTo }] : [{ id: activeTo }]) : undefined;
        if (nodes) void instance.fitView({ nodes, padding: .38, maxZoom: 1.05, duration: reduced ? 0 : 240 });
        else void fitCanvasContents(reduced ? 0 : 240, 1.05, .2);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [instance, activeFrom, activeTo, previewOpen, previewFloating, previewWhole, fitCanvasContents]);

  useEffect(() => {
    setRenderNodes((current) => modelNodes.map((next) => {
      const existing = current.find((item) => item.id === next.id);
      // React Flow stores its measured dimensions on the controlled node. Keep
      // those measurements when selection or editor data changes so a selected
      // group never becomes temporarily "uninitialized" during a drag.
      return existing ? { ...existing, ...next, measured: existing.measured } as EditorNode : next;
    }));
  }, [modelNodes]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const stored = window.sessionStorage.getItem("buildrax:component-palette-position");
      if (!stored) return;
      const position = JSON.parse(stored) as { x?: unknown; y?: unknown };
      if (typeof position.x === "number" && typeof position.y === "number") setComponentPalettePosition({ x: position.x, y: position.y });
    } catch {
      // Ignore a stale session value and keep the safe default position.
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !componentDetached) return;
    try { window.sessionStorage.setItem("buildrax:component-palette-position", JSON.stringify(componentPalettePosition)); } catch { /* Optional palette preference; recovery reports its own failures. */ }
  }, [componentDetached, componentPalettePosition]);

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const drag = componentPaletteDrag.current;
      if (!drag) return;
      setComponentPalettePosition({
        x: Math.max(12, Math.min(event.clientX - drag.offsetX, window.innerWidth - 332)),
        y: Math.max(12, Math.min(event.clientY - drag.offsetY, window.innerHeight - 140)),
      });
    };
    const end = () => { componentPaletteDrag.current = null; setDraggingComponentPalette(false); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || showScenarios || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" || hasTransientInteraction(interaction) || loadingPanel || dragSnapshot) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      dispatchInteraction({ type: "activate-tool", tool: "select" });
      setPanel(null); setInspectorOpen(false); setAiExpanded(false); setExploring(true);
      window.setTimeout(() => document.querySelector<HTMLInputElement>('input[aria-label="Search architecture"]')?.focus(), 0);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [interaction, loadingPanel, dragSnapshot, showScenarios]);

  useEffect(() => {
    // React Flow's built-in arrow handler changes render nodes only. Own this
    // gesture before it reaches the node so recovery and undo see the move.
    function onNudge(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (event.defaultPrevented || readOnly || event.metaKey || event.ctrlKey || event.altKey || target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key) || !selectedNodeIdsRef.current.length || !target?.closest(".react-flow")) return;
      event.preventDefault();
      event.stopPropagation();
      const distance = event.shiftKey ? 10 : 1;
      nudgeSelection(event.key === "ArrowLeft" ? -distance : event.key === "ArrowRight" ? distance : 0, event.key === "ArrowUp" ? -distance : event.key === "ArrowDown" ? distance : 0);
    }
    window.addEventListener("keydown", onNudge, true);
    return () => window.removeEventListener("keydown", onNudge, true);
  });

  useEffect(() => {
    function isTypingTarget(target: EventTarget | null) {
      return target instanceof HTMLElement && Boolean(target.closest("input, textarea, select, [contenteditable=true], [aria-label='Canvas menus'] [role=group]"));
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if (previewOpen) {
        if (event.key === "Escape" && !event.defaultPrevented) closeFlowPreview();
        return;
      }
      if (readOnly || isTypingTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
      if ((event.metaKey || event.ctrlKey) && key === "y") { event.preventDefault(); redo(); return; }
      if ((event.metaKey || event.ctrlKey) && key === "d") { event.preventDefault(); duplicateSelected(); return; }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Backspace" || event.key === "Delete") { event.preventDefault(); removeSelected(); return; }
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key) && selectedNodeIdsRef.current.length) {
        event.preventDefault();
        const distance = event.shiftKey ? 10 : 1;
        nudgeSelection(event.key === "ArrowLeft" ? -distance : event.key === "ArrowRight" ? distance : 0, event.key === "ArrowUp" ? -distance : event.key === "ArrowDown" ? distance : 0);
        return;
      }
      if (key === "v") activateTool("select");
      if (key === "h") activateTool("pan");
      if (key === "n") { activateTool("select"); setPanel((current) => current === "components" ? null : "components"); }
      if (key === "c") activateTool("connect");
      if (key === "s") activateTool("rectangle");
      if (key === "enter" && selectedPrimitive?.kind === "sticky-note" && !event.defaultPrevented
        && event.target instanceof HTMLElement && event.target.closest(".react-flow__node")?.getAttribute("data-id") === selectedPrimitive.id) {
        event.preventDefault();
        activatePrimitiveTextEdit(selectedPrimitive.id);
        return;
      }
      if (key === "enter" && (selectedNode || selectedConnector)) setInspectorOpen(true);
      if (key === "r") activateTool("rectangle");
      if (key === "o") activateTool("circle");
      if (key === "d") activateTool("diamond");
      if (key === "f") activateTool("frame");
      if (key === "l") activateTool("line");
      if (key === "a") activateTool("arrow");
      if (key === "t") activateTool("text");
      if (key === "k") chooseStickyNote();
      if (key === "p") activateTool("freehand");
      if (key === "x") activateTool("eraser");
      if (key === "escape") {
        if (hasTransientInteraction(interaction)) {
          dispatchInteraction({ type: "cancel" });
          setConnectionHoverTargetId(null);
          setQuickInsertPosition(null);
          setPanel(null);
          setMessage("Canvas action cancelled.");
          return;
        }
        if (panel) { setPanel(null); return; }
        if (inspectorOpen) { setInspectorOpen(false); return; }
        activateTool("select"); selectOnly(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function undo() {
    const previous = past.at(-1);
    if (!previous || readOnly) return;
    setFuture((items) => [diagram, ...items]);
    setPast((items) => items.slice(0, -1));
    setDiagram(previous);
  }

  function redo() {
    const next = future[0];
    if (!next || readOnly) return;
    setPast((items) => [...items, diagram]);
    setFuture((items) => items.slice(1));
    setDiagram(next);
  }

  function onNodesChange(changes: NodeChange<EditorNode>[]) {
    const allowed = readOnly ? changes.filter((change) => change.type === "select" || change.type === "dimensions") : changes;
    setRenderNodes((current) => applyNodeChanges(allowed, current));
    const selectionChanges = changes.filter((change) => change.type === "select");
    if (selectionChanges.length) {
      const next = new Set(selectedNodeIdsRef.current);
      for (const change of selectionChanges) {
        if (change.selected) next.add(change.id);
        else next.delete(change.id);
      }
      const resolved = [...next];
      selectedNodeIdsRef.current = resolved;
      setSelectedNodeIds((current) => sameSelection(current, resolved) ? current : resolved);
      setSelectedId((current) => resolved.includes(current ?? "") ? current : resolved.at(-1) ?? null);
    }
  }

  function finishNodeDrag(_: unknown, node: EditorNode) {
    if (!dragSnapshot || readOnly) return;
    const selectedPositions = Object.fromEntries(renderNodes.filter((item) => selectedNodeIdsRef.current.includes(item.id)).map((item) => [item.id, item.position]));
    const finalPositions = { ...selectedPositions, [node.id]: node.position };
    setPast((items) => [...items.slice(-49), dragSnapshot]);
    setFuture([]);
    setDiagram((current) => {
      const next = {
        ...current,
        nodes: current.nodes.map((item) => finalPositions[item.id] && (finalPositions[item.id].x !== item.position.x || finalPositions[item.id].y !== item.position.y) ? { ...item, position: finalPositions[item.id], metadata: { ...item.metadata, manualPosition: true } } : item),
        primitives: current.primitives.map((item) => finalPositions[item.id] ? { ...item, position: finalPositions[item.id] } : item),
      };
      return diagramSchema.parse(persisted ? { ...next, updatedAt: new Date().toISOString() } : bump(next));
    });
    setDragSnapshot(null);
  }

  function nudgeSelection(dx: number, dy: number) {
    const ids = selectedNodeIdsRef.current;
    if (!ids.length || readOnly) return;
    commit((current) => ({
      ...current,
      nodes: current.nodes.map((item) => ids.includes(item.id) ? { ...item, position: { x: item.position.x + dx, y: item.position.y + dy }, metadata: { ...item.metadata, manualPosition: true } } : item),
      primitives: current.primitives.map((item) => ids.includes(item.id) ? { ...item, position: { x: item.position.x + dx, y: item.position.y + dy } } : item),
    }));
  }

  function createSemanticConnection(sourceId: string, targetId: string, allowIncompatible = false) {
    if (readOnly) return false;
    const source = diagram.nodes.find((node) => node.id === sourceId);
    const target = diagram.nodes.find((node) => node.id === targetId);
    if (!source || !target) return false;
    const validation = validateConnection(source, target);
    if (!validation.valid && !allowIncompatible) {
      setMessage(`Cannot connect ${source.name} to ${target.name}: ${validation.reason}`);
      return false;
    }
    if (!allowIncompatible && diagram.connectors.some((connector) => connector.source === source.id && connector.target === target.id)) {
      setMessage(`${source.name} is already connected to ${target.name}.`);
      return false;
    }
    // Compatibility is advisory for manual canvas work. A user may deliberately
    // model an unusual dependency and should see it, not have a failed drag.
    const connectorType = !validation.valid || tool === "line" ? "control-plane" : "http-rest";
    const connector = createConnector(crypto.randomUUID(), source.id, target.id, connectorType, connectorType === "control-plane" ? "relationship" : "HTTPS");
    commit((current) => ({ ...current, connectors: [...current.connectors, connector] }));
    selectOnly(connector.id);
    dispatchInteraction({ type: "finish-connection" });
    setConnectionHoverTargetId(null);
    setInspectorOpen(true);
    setMessage(validation.valid ? "Connection created. Select it to edit its details." : `Connection added as an explicit relationship. Advisory: ${validation.reason}`);
    return true;
  }

  function onConnect(connection: Connection) {
    if (!connection.source || !connection.target) return;
    createSemanticConnection(connection.source, connection.target, true);
  }

  function onConnectStart(_: MouseEvent | TouchEvent, { nodeId }: { nodeId: string | null }) {
    setConnectionHoverTargetId(null);
    dispatchInteraction({ type: "begin-connection", sourceId: nodeId });
  }

  function onConnectEnd(event: MouseEvent | TouchEvent, connectionState: { isValid: boolean | null }) {
    const sourceId = pendingConnectionSourceId;
    if (!sourceId || connectionState.isValid) { dispatchInteraction({ type: "finish-connection" }); setConnectionHoverTargetId(null); return; }
    const point = event instanceof MouseEvent
      ? { x: event.clientX, y: event.clientY }
      : event.changedTouches[0] ? { x: event.changedTouches[0].clientX, y: event.changedTouches[0].clientY } : null;
    if (!point) return;
    setQuickInsertPosition(instance?.screenToFlowPosition(point) ?? { x: 240, y: 180 });
    setPanel("components");
  }

  function addComponent(semanticType: string, dropPosition?: { x: number; y: number }) {
    const item = catalogByType.get(semanticType)!;
    const preferred = dropPosition ?? instance?.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 }) ?? { x: 240, y: 180 };
    const position = nextOpenPosition(diagram, preferred);
    const node = createNode(semanticType, crypto.randomUUID(), item.name, position.x, position.y);
    const source = pendingConnectionSourceId ? diagram.nodes.find((item) => item.id === pendingConnectionSourceId) : undefined;
    const validation = source ? validateConnection(source, node) : undefined;
    // Quick insert is an intentional user decision. If the semantic matrix
    // cannot infer a protocol, retain the relationship as a control-plane
    // connector so the user can refine it instead of silently dropping it.
    const connector = source
      ? createConnector(crypto.randomUUID(), source.id, node.id, validation?.valid ? "http-rest" : "control-plane", validation?.valid ? "HTTPS" : "relationship")
      : undefined;
    commit((current) => ({ ...current, nodes: [...current.nodes, node], connectors: connector ? [...current.connectors, connector] : current.connectors }));
    selectOnly(connector?.id ?? node.id);
    setPanel(null);
    dispatchInteraction({ type: "cancel" });
    if (connector) { setInspectorOpen(true); setMessage(validation?.valid ? "Connection created. Select it to edit its details." : "Connection created as a control-plane relationship. Choose its type in the inspector."); }
  }

  function chooseComponent(semanticType: string) {
    const item = catalogByType.get(semanticType);
    if (!item) return;
    if (quickInsertPosition) {
      addComponent(semanticType, quickInsertPosition);
      setQuickInsertPosition(null);
      return;
    }
    dispatchInteraction({ type: "begin-component-placement", componentType: semanticType });
    setPanel(null);
  }

  function beginComponentPaletteDrag(event: React.PointerEvent<HTMLButtonElement>) {
    if (!componentDetached) return;
    componentPaletteDrag.current = {
      offsetX: event.clientX - componentPalettePosition.x,
      offsetY: event.clientY - componentPalettePosition.y,
    };
    setDraggingComponentPalette(true);
  }

  function addPrimitive(kind: PrimitiveTool, position: CanvasPoint, dimensions = defaultPrimitiveDimensions(kind), style: Record<string, string> = {}) {
    if (readOnly) return;
    const id = crypto.randomUUID();
    commit((current) => ({ ...current, primitives: [...current.primitives, { id, kind, position, dimensions, text: "", style }] }));
    selectOnly(id);
    if (kind === "text" || kind === "sticky-note") dispatchInteraction({ type: "begin-text-edit", id });
    else if (kind !== "freehand") activateTool("select");
  }

  function addImage(file?: File) {
    if (!file || readOnly) return;
    if (!file.type.startsWith("image/")) {
      setMessage("Choose an image file (PNG, JPEG, WebP, GIF, or SVG).");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setMessage("Images must be 3 MB or smaller so the local draft stays responsive.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === "string" ? reader.result : "";
      if (!src.startsWith("data:image/")) return;
      const image = new window.Image();
      image.onload = () => {
        const scale = Math.min(1, 420 / image.naturalWidth, 280 / image.naturalHeight);
        const dimensions = {
          width: Math.max(80, Math.round(image.naturalWidth * scale)),
          height: Math.max(60, Math.round(image.naturalHeight * scale)),
        };
        const center = instance?.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 }) ?? { x: 240, y: 180 };
        addPrimitive("image", { x: center.x - dimensions.width / 2, y: center.y - dimensions.height / 2 }, dimensions, { src });
        setMessage("Image added. Select it to resize or change its layer order.");
      };
      image.onerror = () => setMessage("We could not read that image file.");
      image.src = src;
    };
    reader.readAsDataURL(file);
  }

  function duplicateSelected() {
    if (!selectedId || readOnly) return;
    const selectedComponent = diagram.nodes.find((node) => node.id === selectedId);
    if (selectedComponent) {
      const position = nextOpenPosition(diagram, { x: selectedComponent.position.x + 48, y: selectedComponent.position.y + 48 });
      const duplicate = { ...selectedComponent, id: crypto.randomUUID(), name: `${selectedComponent.name} copy`, position };
      commit((current) => ({ ...current, nodes: [...current.nodes, duplicate] }));
      selectOnly(duplicate.id);
      return;
    }
    const selectedPrimitive = diagram.primitives.find((item) => item.id === selectedId);
    if (selectedPrimitive) {
      const duplicate = { ...selectedPrimitive, id: crypto.randomUUID(), position: { x: selectedPrimitive.position.x + 32, y: selectedPrimitive.position.y + 32 } };
      commit((current) => ({ ...current, primitives: [...current.primitives, duplicate] }));
      selectOnly(duplicate.id);
      return;
    }
    setMessage("Select a component or canvas object to duplicate.");
  }

  function onCanvasNodeClick(event: React.MouseEvent, node: EditorNode) {
    if (readOnly) {
      selectOnly(node.id);
      if (exploring) setExploreFocus({ componentIds: [node.id], flowIds: [] });
      else if (node.type === "semantic" && !previewOpen) { setPanel(null); setInspectorOpen(true); }
      return;
    }
    if (tool === "eraser") { removeById(node.id, true); return; }
    if (tool === "connect") {
      if (node.type !== "semantic") {
        setMessage("Semantic connections can only link architecture components. Use Line or Arrow for decorative canvas objects.");
        return;
      }
      if (!pendingConnectionSourceId) {
        selectOnly(node.id);
        dispatchInteraction({ type: "begin-connection", sourceId: node.id });
        setInspectorOpen(false);
        setMessage(`Source selected: ${(node.data as SemanticFlowNode["data"]).component.name}. Choose a highlighted target.`);
        return;
      }
      setConnectionHoverTargetId(null);
      createSemanticConnection(pendingConnectionSourceId, node.id);
      return;
    }
    const additive = event.shiftKey || event.metaKey || event.ctrlKey;
    if (additive) setSelectedId(node.id);
    else selectOnly(node.id);
    const hasEvidence = node.type === "semantic" && !!componentEvidence(node.data.component);
    if (hasEvidence && !additive) setPanel(null);
    setInspectorOpen(hasEvidence && !additive);
  }

  function onCanvasNodeMouseEnter(_: React.MouseEvent, node: EditorNode) {
    if (pendingConnectionSourceId && node.type === "semantic" && node.id !== pendingConnectionSourceId) setConnectionHoverTargetId(node.id);
  }

  function onCanvasNodeMouseLeave(_: React.MouseEvent, node: EditorNode) {
    setConnectionHoverTargetId((current) => current === node.id ? null : current);
  }

  function chooseStickyNote() {
    setPanel(null);
    activateTool("sticky-note");
    setMessage("");
  }

  function onPaneClick(event: React.MouseEvent) {
    if (ignoreNextPaneClick.current) { ignoreNextPaneClick.current = false; return; }
    const position = instance?.screenToFlowPosition({ x: event.clientX, y: event.clientY }) ?? { x: 200, y: 200 };
    if (pendingComponentType) { addComponent(pendingComponentType, position); return; }
    if (tool === "sticky-note" && !readOnly) {
      if (diagram.primitives.length >= 300) {
        activateTool("select");
        setMessage("This canvas has reached its object limit.");
        return;
      }
      addPrimitive("sticky-note", position);
      return;
    }
    if (tool === "connect") {
      if (pendingConnectionSourceId) {
        dispatchInteraction({ type: "finish-connection" });
        setConnectionHoverTargetId(null);
        setMessage("Connection target cleared. Choose another source, or press Escape to return to selection.");
      } else selectOnly(null);
      return;
    }
    // Drawing is completed by mouse down/move/up. Handling the subsequent pane
    // click here created a second shape and cleared the first shape's selection.
    if (tool === "circle" || drawableTools.includes(tool as PrimitiveTool)) return;
    selectOnly(null);
    setInspectorOpen(false);
  }

  function onPaneDoubleClick(event: React.MouseEvent) {
    if (readOnly || tool !== "select") return;
    setQuickInsertPosition(canvasPoint(event));
    setPanel("components");
    setMessage("Choose a component to insert at this position.");
  }

  function onCanvasDoubleClick(event: React.MouseEvent<HTMLDivElement>) {
    if (!isPaneEvent(event)) return;
    onPaneDoubleClick(event);
  }

  function saveViewport(viewport: { x: number; y: number; zoom: number }) {
    if (readOnlyRef.current || scenarioPreview.current || previewCamera.current) return;
    const previous = latest.current.viewport;
    if (Math.abs(previous.x - viewport.x) < 1 && Math.abs(previous.y - viewport.y) < 1 && Math.abs(previous.zoom - viewport.zoom) < .001) return;
    setDiagram((current) => ({ ...current, viewport }));
  }

  function canvasPoint(event: React.MouseEvent) {
    return instance?.screenToFlowPosition({ x: event.clientX, y: event.clientY }) ?? { x: event.clientX, y: event.clientY };
  }

  function isPaneEvent(event: React.MouseEvent) {
    return event.target instanceof HTMLElement && Boolean(event.target.closest(".react-flow__pane"));
  }

  function startDrawing(event: React.PointerEvent) {
    if (event.button !== 0 || !event.isPrimary) return;
    if (readOnly || (!drawableTools.includes(tool as PrimitiveTool) && tool !== "circle") || !isPaneEvent(event)) return;
    const point = canvasPoint(event);
    const kind: PrimitiveTool = tool === "circle" ? "ellipse" : tool as PrimitiveTool;
    if (kind === "freehand") {
      strokePointer.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      freehandPreview.current?.begin(point);
    }
    dispatchInteraction({ type: "begin-drawing", draft: { kind, start: point, current: point, points: [point], lockAspect: tool === "circle" || kind === "diamond" || event.shiftKey, style: kind === "arrow" ? { arrowStyle, arrowTexture } : tool === "circle" ? { shape: "circle" } : {} } });
  }

  function updateDrawing(event: React.PointerEvent) {
    if (!drawDraft) return;
    if (drawDraft.kind !== "freehand") {
      dispatchInteraction({ type: "update-drawing", update: (current) => ({ ...current, current: canvasPoint(event) }) });
      return;
    }
    if (strokePointer.current !== event.pointerId) return;
    const coalesced = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const sample of coalesced.length ? coalesced : [event.nativeEvent]) {
      freehandPreview.current?.append(instance?.screenToFlowPosition({ x: sample.clientX, y: sample.clientY }) ?? { x: sample.clientX, y: sample.clientY });
    }
  }

  function finishDrawing(event: React.PointerEvent) {
    if (!drawDraft) return;
    if (drawDraft.kind === "freehand" && strokePointer.current !== event.pointerId) return;
    ignoreNextPaneClick.current = true;
    // React Flow emits its pane click after our mouse-up callback. Keep the
    // guard alive long enough for that event instead of clearing it in the
    // same turn, which was deselecting newly created text objects.
    window.setTimeout(() => { ignoreNextPaneClick.current = false; }, 180);
    const draft = drawDraft.kind === "freehand"
      ? { ...drawDraft, current: canvasPoint(event), points: freehandPreview.current?.finish(canvasPoint(event)) ?? [] }
      : drawDraft;
    strokePointer.current = null;
    dispatchInteraction({ type: "finish-drawing", keepTool: draft.kind === "freehand" });
    if (draft.kind === "freehand" && draft.points.length < 2) { setMessage("Drag to draw freehand ink."); return; }
    const bounds = draftBounds(draft);
    const relativePoints = draft.points.map((point) => ({ x: Number((point.x - bounds.position.x).toFixed(2)), y: Number((point.y - bounds.position.y).toFixed(2)) }));
    addPrimitive(draft.kind, bounds.position, bounds.dimensions, draft.kind === "freehand" ? { points: JSON.stringify(relativePoints) } : draft.style ?? {});
  }

  function cancelPointerInteraction() {
    freehandPreview.current?.cancel();
    strokePointer.current = null;
    if (!drawDraft && !pendingConnectionSourceId) return;
    dispatchInteraction({ type: "cancel" });
    setConnectionHoverTargetId(null);
    setQuickInsertPosition(null);
    setMessage("Pointer action cancelled safely.");
  }

  function onCanvasDragOver(event: React.DragEvent) {
    if (!event.dataTransfer.types.includes("application/buildrax-component")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }

  function onCanvasDrop(event: React.DragEvent) {
    const semanticType = event.dataTransfer.getData("application/buildrax-component");
    if (!semanticType || readOnly) return;
    event.preventDefault();
    const position = instance?.screenToFlowPosition({ x: event.clientX, y: event.clientY }) ?? { x: 240, y: 180 };
    addComponent(semanticType, position);
  }

  function removeById(id: string, keepTool = false) {
    if (readOnly) return;
    commit((current) => ({ ...current, nodes: current.nodes.filter((node) => node.id !== id), primitives: current.primitives.filter((item) => item.id !== id), connectors: current.connectors.filter((edge) => edge.id !== id && edge.source !== id && edge.target !== id) }));
    selectOnly(null);
    setInspectorOpen(false);
    if (!keepTool) activateTool("select");
  }

  function removeSelected() {
    const ids = selectedNodeIds.length ? selectedNodeIds : selectedId ? [selectedId] : [];
    if (!ids.length) { activateTool("eraser"); return; }
    commit((current) => ({
      ...current,
      nodes: current.nodes.filter((node) => !ids.includes(node.id)),
      primitives: current.primitives.filter((item) => !ids.includes(item.id)),
      connectors: current.connectors.filter((edge) => !ids.includes(edge.id) && !ids.includes(edge.source) && !ids.includes(edge.target)),
    }));
    selectOnly(null);
    setInspectorOpen(false);
    if (tool !== "eraser") activateTool("select");
  }

  function updateSelected(patch: Record<string, string>) {
    if (!selectedId) return;
    commit((current) => ({ ...current, nodes: current.nodes.map((node) => node.id === selectedId ? { ...node, ...patch } : node), primitives: current.primitives.map((item) => item.id === selectedId ? { ...item, text: patch.text ?? item.text } : item) }));
  }

  function updateSelectedNodeAppearance(patch: Record<string, string>) {
    if (!selectedNode || readOnly) return;
    commit((current) => ({
      ...current,
      nodes: current.nodes.map((node) => node.id === selectedNode.id ? { ...node, metadata: { ...node.metadata, ...patch } } : node),
    }));
  }

  function updateSelectedPrimitiveStyle(patch: Record<string, string>) {
    if (!selectedPrimitive || readOnly) return;
    commit((current) => ({ ...current, primitives: current.primitives.map((item) => item.id === selectedPrimitive.id ? { ...item, style: { ...item.style, ...patch } } : item) }));
  }

  function moveSelectedLayer(direction: "front" | "back") {
    const ids = selectedNodeIds.length ? selectedNodeIds : selectedId ? [selectedId] : [];
    if (!ids.length || readOnly) return;
    const values = [...diagram.nodes.map((item, index) => typeof item.metadata.zIndex === "number" ? item.metadata.zIndex : index), ...diagram.primitives.map((item, index) => Number(item.style.zIndex ?? diagram.nodes.length + index))];
    const nextZIndex = direction === "front" ? Math.max(0, ...values) + 1 : Math.min(0, ...values) - 1;
    commit((current) => ({
      ...current,
      nodes: current.nodes.map((item) => ids.includes(item.id) ? { ...item, metadata: { ...item.metadata, zIndex: nextZIndex } } : item),
      primitives: current.primitives.map((item) => ids.includes(item.id) ? { ...item, style: { ...item.style, zIndex: String(nextZIndex) } } : item),
    }));
    setMessage(direction === "front" ? "Moved to front." : "Sent to back.");
  }

  async function copyDocumentation() {
    if (!docs) { setMessage("Generate documentation before copying it."); return; }
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(docs);
      else {
        const fallback = document.createElement("textarea");
        fallback.value = docs;
        fallback.setAttribute("readonly", "");
        fallback.style.position = "fixed";
        fallback.style.opacity = "0";
        document.body.appendChild(fallback);
        fallback.select();
        const copied = document.execCommand("copy");
        fallback.remove();
        if (!copied) throw new Error("Clipboard command was rejected.");
      }
      setMessage("Documentation copied.");
    } catch { setMessage("Copy is unavailable in this browser. Use Markdown export instead."); }
  }

  async function openHistory() {
    if (!persisted) return;
    setPanel("history");
    setLoadingPanel(true);
    try {
      const response = await fetch(`/api/v1/diagrams/${diagram.id}/versions?limit=50`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Version history could not be loaded.");
      setVersions(body.versions ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Version history could not be loaded.");
    } finally { setLoadingPanel(false); }
  }

  async function restoreVersion(version: number) {
    if (!persisted || readOnly || version === diagram.version) return;
    setLoadingPanel(true);
    try {
      const response = await fetch(`/api/v1/diagrams/${diagram.id}/versions/${version}/restore`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idempotencyKey: crypto.randomUUID() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Version could not be restored.");
      irBase.current = body.snapshot.ir;
      irVersion.current = body.saved?.ir_version ?? body.snapshot.irVersion;
      setDiagram(body.snapshot.materializedDiagram);
      setPast([]);
      setFuture([]);
      setMessage(`Version ${version} restored as version ${body.saved?.version ?? body.snapshot.diagramVersion}.`);
      await openHistory();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Version could not be restored.");
    } finally { setLoadingPanel(false); }
  }

  function insertDocumentation(template: string) {
    documentSource.current = "user-edit";
    let nextLength = 0;
    setDocs((current) => {
      const withoutSlash = current.replace(/(?:^|\s)\/[a-z]*$/i, (match) => match.startsWith(" ") ? " " : "");
      const separator = withoutSlash.trim() ? "\n\n" : "";
      const next = `${withoutSlash}${separator}${template}`;
      nextLength = next.length;
      return next;
    });
    setDocumentMode("edit");
    requestAnimationFrame(() => {
      documentInputRef.current?.focus();
      documentInputRef.current?.setSelectionRange(nextLength, nextLength);
    });
  }

  function wrapDocumentation(prefix: string, suffix = prefix, fallback: string) {
    documentSource.current = "user-edit";
    const input = documentInputRef.current;
    const start = input?.selectionStart ?? docs.length;
    const end = input?.selectionEnd ?? docs.length;
    const selected = docs.slice(start, end) || fallback;
    setDocs(`${docs.slice(0, start)}${prefix}${selected}${suffix}${docs.slice(end)}`);
    setDocumentMode("edit");
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    });
  }

  function updateFirstTable(mutator: (rows: string[][]) => string[][]) {
    documentSource.current = "user-edit";
    const lines = docs.split("\n");
    const start = lines.findIndex((line) => line.trim().startsWith("|"));
    if (start < 0) { insertDocumentation("| Column | Value |\n| --- | --- |\n| Item | Details |"); return; }
    let end = start;
    while (end < lines.length && lines[end].trim().startsWith("|")) end += 1;
    const rows = lines.slice(start, end).filter((line) => !/^\|?\s*:?-{3,}/.test(line.trim())).map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
    const nextRows = mutator(rows);
    const columnCount = nextRows[0]?.length ?? 2;
    const markdown = [
      `| ${nextRows[0].join(" | ")} |`,
      `| ${Array.from({ length: columnCount }, () => "---").join(" | ")} |`,
      ...nextRows.slice(1).map((row) => `| ${row.join(" | ")} |`),
    ];
    lines.splice(start, end - start, ...markdown);
    setDocs(lines.join("\n"));
  }

  function addDocumentImage(file?: File) {
    if (!file || !file.type.startsWith("image/")) { setMessage("Choose an image to embed in the document."); return; }
    if (file.size > 2 * 1024 * 1024) { setMessage("Document images must be 2 MB or smaller."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === "string" ? reader.result : "";
      if (src.startsWith("data:image/")) insertDocumentation(`![${file.name}](${src})`);
    };
    reader.readAsDataURL(file);
  }

  function focusDocumentNode(id: string) {
    setSelectedId(id);
    setDocumentView("both");
    setPanel(null);
    requestAnimationFrame(() => instance?.fitView({ nodes: [{ id }], padding: .45, duration: 280 }));
  }

  async function draftDocumentationFromCanvas() {
    setLoadingPanel(true);
    try {
      const ir = architectureIRFromDiagram(diagram, irBase.current);
      const response = await fetch("/api/v1/ai/documentation", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ diagram, ir, presentation: presentationFromDiagram(diagram), irVersion: Math.max(1, irVersion.current), persist: false }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      const intro = documentPrompt.trim() ? `## AI draft: ${documentPrompt.trim()}\n\n` : "";
      documentSource.current = "ai-generated";
      setDocs((current) => `${current.trim()}${current.trim() ? "\n\n" : ""}${intro}${body.markdown}`);
      setDocumentPrompt("");
      setDocumentMode("edit");
      setMessage("AI draft added. Review it before sharing.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Documentation draft failed."); }
    finally { setLoadingPanel(false); }
  }

  function updateSelectedConnector(patch: Partial<Diagram["connectors"][number]>) {
    if (!selectedConnector) return;
    commit((current) => ({ ...current, connectors: current.connectors.map((connector) => connector.id === selectedConnector.id ? { ...connector, ...patch } : connector) }));
  }

  async function runLayout() {
    if (readOnly) return;
    const source = latest.current;
    try {
      const next = await autoLayout(source);
      if (latest.current !== source) {
        setMessage("The canvas changed while arranging. Run auto layout again.");
        return;
      }
      if (next === source) {
        setMessage("All components have manual positions; their placement was preserved.");
        return;
      }
      commit(next);
      setMessage("Layout updated. Manually positioned components were preserved.");
      setTimeout(() => instance?.fitView({ padding: .2, duration: 500 }), 40);
    } catch {
      setMessage("Layout could not be completed. Your canvas is unchanged; try again.");
    }
  }

  async function runReview() {
    setPanel("review");
    if (!persisted) {
      setReviews(reviewArchitectureIR(architectureIRFromDiagram(diagram, irBase.current), diagram.version));
      return;
    }
    setLoadingPanel(true);
    try {
      const ir = architectureIRFromDiagram(diagram, irBase.current);
      const response = await fetch("/api/v1/ai/reviews", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ diagram, ir, presentation: presentationFromDiagram(diagram), irVersion: Math.max(1, irVersion.current), persist: persisted && cloudSave.state === "saved" }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setReviews(body.findings);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Review failed."); }
    finally { setLoadingPanel(false); }
  }

  async function generateDocs() {
    if (docs && !window.confirm("Replace your current document with a generated draft?")) return;
    setPanel("docs");
    if (!persisted) {
      documentSource.current = "ai-generated";
      setDocs(formatArchitectureBrief());
      return;
    }
    setLoadingPanel(true);
    try {
      const ir = architectureIRFromDiagram(diagram, irBase.current);
      const response = await fetch("/api/v1/ai/documentation", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ diagram, ir, presentation: presentationFromDiagram(diagram), irVersion: Math.max(1, irVersion.current), persist: false }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      documentSource.current = "ai-generated";
      setDocs(body.markdown);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Documentation failed."); }
    finally { setLoadingPanel(false); }
  }

  async function requestChange() {
    const prompt = command.trim();
    if (prompt.length < 4 || chatRequest.current || readOnly) return;
    chatRequest.current = true;
    setChatBusy(true);
    setChatTurns((items) => [...items.slice(-19), { prompt }]);
    setCommand("");
    const updateReply = (reply: string, failed = false) => setChatTurns((items) => [...items.slice(0, -1), { prompt, reply, failed }]);
    try {
      const response = await fetch("/api/v1/ai/change-plans", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ diagram, command: prompt, requestId: crypto.randomUUID(), history: chatTurns.slice(-4).map(({ prompt }) => prompt) }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      const proposal = body.plan as ChangePlan;
      const changes = proposal.addedNodes.length + proposal.changedNodes.length + proposal.removedNodeIds.length + proposal.addedConnectors.length + proposal.removedConnectorIds.length;
      updateReply(body.reply || (changes ? "Review the proposed changes before applying them." : "No canvas change was proposed."));
      if (changes) {
        changeBase.current = JSON.stringify([diagram.nodes, diagram.connectors, diagram.assumptions]);
        setChangePlan(proposal);
      }
    } catch (error) { updateReply(error instanceof Error ? error.message : "Could not prepare the change.", true); }
    finally { chatRequest.current = false; setChatBusy(false); refreshCredits(); }
  }

  async function toggleShareLink() {
    if (!projectId) return;
    try {
      if (shareLink) {
        const response = await fetch("/api/v1/share-links", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: shareLink.id }) });
        if (!response.ok) throw new Error((await response.json()).error ?? "Could not revoke the share link.");
        setShareLink(null);
        setMessage("Read-only share link revoked.");
        return;
      }
      const response = await fetch("/api/v1/share-links", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not create a share link.");
      const url = `${location.origin}${body.url}`;
      setShareLink({ id: body.id, url });
      await navigator.clipboard?.writeText(url);
      setMessage("Read-only link copied. It expires in seven days.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Share link action failed."); }
  }

  function applyChangePlan() {
    if (!changePlan) return;
    try {
      const current = latest.current;
      if (changeBase.current !== JSON.stringify([current.nodes, current.connectors, current.assumptions])) throw new Error("The diagram changed. Request a fresh preview.");
      commit(applyArchitectureChange(current, changePlan));
      setMessage("Changes applied to the canvas.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "The change could not be applied."); }
    setChangePlan(null);
  }

  function formatArchitectureBrief() {
    const ir = architectureIRFromDiagram(diagram, irBase.current);
    return documentArchitectureIR(ir, Math.max(1, irVersion.current), diagram.version);
  }

  async function formatHandoffBrief() {
    const brief = formatArchitectureBrief();
    const templateId = irBase.current.provenance.templateId;
    let patternReferences = "";
    if (templateId?.startsWith("system-design/") || diagram.nodes.some(({ id }) => id.startsWith("pd_"))) {
      const { canvasPatternNotes } = await import("@/lib/system-design/canvas-patterns");
      patternReferences = canvasPatternNotes(diagram.nodes, templateId);
    }
    const components = referenceView(templateId) === "components" ? componentNotes(diagram.nodes, templateId?.startsWith("case-study/")) : "";
    return [brief, patternReferences, components].filter(Boolean).join("\n\n");
  }

  function addDesignPattern(pattern: DesignPattern) {
    if (readOnlyRef.current) return "This canvas is read-only.";
    const result = diagramSchema.safeParse(latest.current);
    if (!result.success) return "This canvas couldn’t be read. Reopen it and try again.";
    try {
      commit(insertPattern(result.data, pattern, crypto.randomUUID()));
      setPanel(null);
      setMessage(`${pattern.name} added to the canvas.`);
      captureProductEvent("pattern_inserted");
      setTimeout(() => instance?.fitView({ padding: .2, duration: 250 }), 40);
    } catch {
      return "This canvas has reached its component or connection limit. Remove unused items and try again.";
    }
  }

  function clearReferenceClone() {
    setDismissedClone(pendingReference?.template.id);
    setCloneError("");
    const url = new URL(window.location.href);
    url.searchParams.delete("clone");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }

  async function cloneIntoCanvas() {
    if (!pendingReference || cloning || (readOnlyRef.current && !accessReadOnly)) return;
    setCloning(true);
    try {
      const copy = pendingReference.pattern
        ? insertPattern(latest.current, pendingReference.pattern, crypto.randomUUID())
        : insertTemplateGraph(latest.current, pendingReference.template.diagram, `copy_${crypto.randomUUID()}_`);
      if (accessReadOnly) {
        const { saveArchitecture } = await import("@/components/start/save-architecture");
        const now = new Date().toISOString();
        const href = await saveArchitecture({
          diagram: { ...copy, id: crypto.randomUUID(), title: (diagram.title + " · Copy").slice(0, 160), version: 1, createdAt: now, updatedAt: now },
          authenticated: persisted,
        });
        router.replace(href);
        return;
      }
      commit(copy);
      if (!docs.includes(pendingReference.document)) {
        documentSource.current = "user-edit";
        setDocs([docs, pendingReference.document].filter(Boolean).join("\n\n"));
      }
      setMessage(`${pendingReference.template.name} cloned into this canvas.`);
      clearReferenceClone();
      setTimeout(() => instance?.fitView({ padding: .2, duration: 250 }), 40);
    } catch (error) {
      setCloneError(error instanceof Error ? error.message : "The copy could not be created.");
    } finally {
      setCloning(false);
    }
  }

  async function openProjectDestination(id: string, local: boolean) {
    if (id === (local ? diagram.id : projectId)) { setProjectsOpen(false); return; }
    if (!accessReadOnly && !await localRecovery.flush()) { setMessage("Save your local recovery before switching projects."); return; }
    if (local) try { sessionStorage.setItem("buildrax-active-draft", id); } catch { /* The draft is available by URL. */ }
    router.push(local ? `/draft/${id}` : `/projects/${id}/canvas`);
  }

  async function copyAgentHandoff() {
    try {
      const instruction = "Inspect the current repository before proposing changes. Map relevant files to the architecture below, flag conflicts and unresolved decisions, then propose one scoped implementation slice and its acceptance checks. Ask for confirmation before making changes.";
      await navigator.clipboard.writeText(`${instruction}\n\n${await formatHandoffBrief()}`);
      setMessage("Starter prompt and architecture brief copied.");
    } catch {
      setMessage("Copy is unavailable. Download the architecture brief from Handoff.");
    }
  }

  async function exportFile(format: "json" | "mermaid" | "markdown" | "png" | "svg") {
    const ir = architectureIRFromDiagram(diagram, irBase.current);
    if (format === "json") return downloadText(JSON.stringify(ir, null, 2), safeFilename(ir.intent.title, "json"), "application/json");
    if (format === "mermaid") return downloadText(architectureIRToMermaid(ir), safeFilename(ir.intent.title, "mmd"), "text/plain");
    if (format === "markdown") {
      const markdown = await formatHandoffBrief();
      return downloadText(markdown, safeFilename(diagram.title, `v${diagram.version}.md`), "text/markdown");
    }
    const viewport = document.querySelector(`.${styles.reactFlow} .react-flow__viewport`) as HTMLElement | null;
    if (!viewport) return;
    const image = await import("html-to-image");
    const dataUrl = format === "png" ? await image.toPng(viewport, { backgroundColor: getComputedStyle(document.documentElement).getPropertyValue("--bg") }) : await image.toSvg(viewport, { backgroundColor: getComputedStyle(document.documentElement).getPropertyValue("--bg") });
    const anchor = document.createElement("a"); anchor.href = dataUrl; anchor.download = safeFilename(diagram.title, format); anchor.click();
  }

  const toolbar: Array<{ tool: Exclude<CanvasTool, "select" | "pan">; label: string; icon: React.ReactNode }> = [
    { tool: "rectangle", label: "Rectangle (R)", icon: <Square size={17} /> }, { tool: "circle", label: "Circle (O)", icon: <Circle size={17} /> },
    { tool: "diamond", label: "Diamond (D)", icon: <Diamond size={17} /> }, { tool: "frame", label: "Frame (F)", icon: <Frame size={17} /> },
    { tool: "line", label: "Line (L) — place a relationship", icon: <Minus size={17} /> }, { tool: "arrow", label: "Arrow (A) — place a directional arrow", icon: <ArrowRight size={17} /> },
    { tool: "text", label: "Text (T)", icon: <Type size={17} /> },
    { tool: "sticky-note", label: "Sticky note (K)", icon: <StickyNote size={17} /> },
    { tool: "freehand", label: "Freehand (P)", icon: drawDraft?.kind === "freehand" ? <PenLine size={18} /> : <Pencil size={17} /> }, { tool: "connect", label: "Connect components (C)", icon: <Cable size={17} /> }, { tool: "eraser", label: "Eraser (X) — remove objects", icon: <Eraser size={17} /> },
  ];

  useEffect(() => {
    if (readOnly) return;
    async function protectInternalNavigation(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") as HTMLAnchorElement | null : null;
      if (!anchor) return;
      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin || destination.pathname === window.location.pathname) return;
      event.preventDefault();
      if (!await localRecovery.flush()) return;
      void cloudSave.flush();
      window.location.assign(destination.href);
    }
    window.document.addEventListener("click", protectInternalNavigation, true);
    return () => window.document.removeEventListener("click", protectInternalNavigation, true);
  }, [cloudSave, localRecovery, readOnly]);

  const showInspector = !panel && inspectorOpen && Boolean(selectedNode || selectedConnector);
  const templateId = irBase.current.provenance.templateId;
  const hasReference = Boolean(onView) || isReferenceDesign(templateId);
  const currentReferenceView = componentFirst ? "components" : referenceView(templateId);
  async function switchReference(view: ReferenceView) {
    if (onView) return onView(view, previewOpen);
    if (!templateId || view === currentReferenceView || switchingReference) return;
    setSwitchingReference(view);
    setReferenceError("");
    try {
      if (!accessReadOnly && !await localRecovery.flush()) throw new Error("Browser recovery failed.");
      const { openReferenceView } = await import("@/lib/reference-design/draft");
      const id = await openReferenceView(templateId, diagram.id, view, referenceViews);
      try { sessionStorage.setItem("buildrax-active-draft", id); } catch { /* The draft is already saved. */ }
      router.push(`/draft/${id}${previewOpen ? "?preview=1" : ""}`);
    } catch {
      setReferenceError("Couldn’t open the other view. Try again.");
      setSwitchingReference(undefined);
    }
  }

  const chatVisible = aiExpanded && !readOnly && !panel && !inspectorOpen;
  const removedConnectionCount = changePlan ? diagram.connectors.filter(({ id, source, target }) =>
    changePlan.removedConnectorIds.includes(id) || changePlan.removedNodeIds.includes(source) || changePlan.removedNodeIds.includes(target),
  ).length : 0;
  const dock = previewOpen ? "preview" : panel === "docs" ? documentView === "document" ? "document" : "docs" : showInspector || panel === "review" || panel === "export" || panel === "history" || panel === "patterns" || chatVisible ? "details" : undefined;
  const fitCanvas = () => fitCanvasContents(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300);

  function openFlowPreview() {
    setPreviewStep(null);
    setFeatureMode(false);
    setPreviewFloating(false);
    setPreviewWhole(false);
    activateTool("select");
    setInspectorOpen(false);
    setAiExpanded(false);
    setPanel("preview");
  }

  function closeFlowPreview() {
    setPanel(null);
    requestAnimationFrame(() => previewTrigger.current?.focus());
  }

  const importedRepository = irBase.current.provenance.templateId === repositoryImportId;
  return <div className={styles.screen} data-reference={hasReference || importedRepository}>
    <header className={styles.topbar}>
      <div className={styles.editorBrand}><Brand />
      {(!accessReadOnly || projectId || referenceViews) && <button className={styles.projectToggle} type="button" aria-expanded={projectsOpen && !previewOpen} aria-label="Projects" title="Projects" disabled={previewOpen} onClick={() => setProjectsOpen(!projectsOpen)}><FolderKanban size={17} /></button>}</div>
      <div className={styles.crumb}>
        <input aria-label="Diagram title" value={diagram.title} readOnly={readOnly || previewOpen} onChange={(event) => setDiagram((current) => ({ ...current, title: event.target.value }))} onBlur={() => { if (!previewOpen) commit((current) => current); }} />
        <span className={styles.status} aria-label="Browser recovery status"><span className={styles.statusDot} />{readOnly ? "Read only" : localRecovery.error ? "Browser recovery failed" : localRecovery.status === "saved" ? "Saved locally" : "Saving locally…"}{persisted && ` · Cloud ${cloudSave.state.replace("auth-required", "sign-in required")}`}</span>
      </div>
      <CanvasMenus menus={[
        { label: "File", content: <>
          <a href="/dashboard"><FolderKanban size={15} /> Projects</a>
          {!readOnly && <a href="/import-repository"><Boxes size={15} /> Import repository</a>}
          {!readOnly && <button onClick={() => persisted ? setMessage("Canvas cloud saving runs automatically. Documents are currently recovered on this device only. Check both save indicators before leaving.") : setShowSaveGate(true)}><Save size={15} /> {persisted ? "Save status" : "Save to workspace"}</button>}
          <button onClick={() => setPanel("export")}><Download size={15} /> Export architecture</button>
          {persisted && <button onClick={() => void openHistory()}><History size={15} /> Version history</button>}
          {persisted && projectId && <button onClick={() => void toggleShareLink()}><Share2 size={15} /> {shareLink ? "Revoke share link" : "Share read-only link"}</button>}
          {persisted && projectOptions.some((project) => project.id !== projectId) && <div className={styles.menuSection}>
            <p>Switch project</p>
            {projectOptions.filter((project) => project.id !== projectId).map((project) => <a key={project.id} href={`/projects/${project.id}/canvas`}>{project.name}</a>)}
          </div>}
        </> },
        ...(!readOnly ? [{ label: "Edit", content: <>
          <button onClick={undo} disabled={previewOpen || !past.length}><Undo2 size={15} /> Undo</button>
          <button onClick={redo} disabled={previewOpen || !future.length}><Redo2 size={15} /> Redo</button>
          {selectedPrimitive?.kind === "sticky-note" && <button onClick={() => activatePrimitiveTextEdit(selectedPrimitive.id)} disabled={previewOpen}><StickyNote size={15} /> Edit sticky note</button>}
          <button onClick={duplicateSelected} disabled={previewOpen || (!selectedNode && !selectedPrimitive)}><Copy size={15} /> Duplicate selection</button>
          <button onClick={() => { setPanel(null); setInspectorOpen(true); }} disabled={previewOpen || (!selectedNode && !selectedConnector)}><SlidersHorizontal size={15} /> Edit properties</button>
          <button onClick={removeSelected} disabled={previewOpen || (!selectedId && !selectedNodeIds.length)}><Trash2 size={15} /> Delete selection</button>
        </> }] : []),
        { label: "View", content: <>
          <button className={`${styles.topButton} ${styles.exploreToggle}`} aria-label={exploring ? "Exit Explore" : "Explore architecture"} aria-pressed={exploring} disabled={previewOpen || showScenarios || hasTransientInteraction(interaction) || loadingPanel || Boolean(dragSnapshot)} onClick={toggleExplore}>{exploring ? "Exit Explore" : "Explore"}</button>
        <button className={`${styles.topButton} ${styles.exploreToggle}`} aria-label="Open scenarios" disabled={previewOpen || showScenarios || hasTransientInteraction(interaction) || loadingPanel || Boolean(dragSnapshot)} onClick={() => { setShowScenarios(true); setPanel(null); setInspectorOpen(false); setAiExpanded(false); dispatchInteraction({ type: "activate-tool", tool: "select" }); }}>Scenarios</button>
        <button onClick={fitCanvas}><Focus size={15} /> Fit canvas</button>
          <button onClick={() => instance?.zoomIn()}><ZoomIn size={15} /> Zoom in</button>
          <button onClick={() => instance?.zoomOut()}><ZoomOut size={15} /> Zoom out</button>
          <button onClick={() => setShowMiniMap((current) => !current)}><MapIcon size={15} /> {showMiniMap ? "Hide minimap" : "Show minimap"}</button>
        </> },
        { label: "Tools", content: <>
          {!readOnly && <><button onClick={() => setPanel("components")}><Boxes size={15} /> Component library</button>
          <button onClick={() => { setInspectorOpen(false); setPanel("patterns"); }} disabled={previewOpen || showScenarios}><Boxes size={15} /> Add a design pattern</button>
          <button onClick={() => { setPanel(null); setInspectorOpen(false); setAiExpanded(true); }} disabled={previewOpen}><Sparkles size={15} /> Ask AI</button>
          <button onClick={runLayout} disabled={previewOpen}><LayoutDashboard size={15} /> Auto layout</button></>}
          <button onClick={runReview}><ShieldCheck size={15} /> Review architecture</button>
          <button onClick={() => setPanel("docs")}><FileText size={15} /> Documentation</button>
        </> },
      ]} />
      <div className={styles.topActions}>
        {!hasReference && !persisted && <CanvasGuestCredits />}
        <button className={`${styles.topButton} ${styles.previewButton}`} ref={previewTrigger} onClick={openFlowPreview} disabled={previewOpen || showScenarios || hasTransientInteraction(interaction) || Boolean(dragSnapshot) || !diagram.nodes.length} aria-label="Play preview"><Play size={15} /><span>Play preview</span></button>
        <button className={`${styles.topButton} ${styles.handoffButton}`} aria-label="Handoff" onClick={() => setPanel("export")}><Download size={14} /><span>Handoff</span></button>
        <ThemeToggle />
      </div>
    </header>
    {hasReference && <div className={styles.referenceNav}>
      <div role="group" aria-label="Architecture view">
        <button type="button" aria-pressed={currentReferenceView === "highLevel"} disabled={!!switchingReference || Boolean(dragSnapshot)} onClick={() => void switchReference("highLevel")}><LayoutDashboard size={15} aria-hidden="true" /> {viewNames.highLevel}</button>
        <button type="button" aria-pressed={currentReferenceView === "components"} disabled={!!switchingReference || Boolean(dragSnapshot)} onClick={() => void switchReference("components")}><Boxes size={15} aria-hidden="true" /> {viewNames.components}</button>
      </div>
      {(workflowGraph?.workflows?.length || isReferenceDesign(templateId)) ? <button type="button" aria-pressed={previewOpen && featureMode} onClick={()=>{
        if (!previewOpen) openFlowPreview();
        setFeatureMode(!previewOpen || !featureMode);
      }}><Boxes size={15}/> Feature viewer</button> : null}
      {onView && !importedRepository && <button type="button" disabled={previewOpen} onClick={() => setPanel(panel === "docs" ? null : "docs")}><FileText size={15} /> Design notes</button>}
      {importedRepository && <div role="group" aria-label="Repository architecture">
        <button type="button" aria-pressed={panel==="docs"} disabled={previewOpen} onClick={()=>setPanel(panel==="docs"?null:"docs")}><FileText size={15}/> Source findings</button>
      </div>}
      {!persisted && <CanvasGuestCredits />}
      {referenceError ? <span role="alert">{referenceError}</span> : switchingReference ? <span role="status">Opening {viewNames[switchingReference].toLowerCase()}…</span>
        : !onView && currentReferenceView === "components" && <span className={styles.referenceHint}>Select a node to read what it does and see its source.</span>}
    </div>}
    {importedRepository && !hasReference && <div className={styles.referenceNav}>
      <div role="group" aria-label="Repository architecture">
        <button type="button" aria-pressed={panel === "docs"} disabled={previewOpen} onClick={() => { setInspectorOpen(false); setPanel(panel === "docs" ? null : "docs"); }}><FileText size={15} aria-hidden="true" /> Source findings</button>
        {!readOnly && <button type="button" aria-pressed={chatVisible} disabled={showScenarios} onClick={() => { setPanel(null); setInspectorOpen(false); setAiExpanded(!chatVisible); }}><Sparkles size={15} aria-hidden="true" /> Transform with AI</button>}
      </div>
      <span className={styles.referenceHint}>Solid lines show source references. Dashed lines show inferences.</span>
    </div>}
    <main className={styles.workspace} data-dock={dock} data-projects={projectsOpen && !previewOpen} data-preview-floating={previewOpen && previewFloating}>
      {projectsOpen && !previewOpen && <CanvasProjects diagramId={diagram.id} projectId={projectId} knownProjects={persisted ? projectOptions : undefined} onClose={() => setProjectsOpen(false)} onOpen={(id, local) => void openProjectDestination(id, local)} />}
      {!readOnly && localRecovery.error && <div className={styles.recoveryWarning} role="alert">
        <strong>Local recovery needs attention</strong><p>{localRecovery.error}</p>
        <button onClick={localRecovery.download}>Download recovery copy</button>
        <button onClick={localRecovery.retry}>Retry local save</button>
      </div>}
      {persisted && cloudSave.message && <div className={styles.cloudWarning} role="status">{cloudSave.message}</div>}
      <div ref={canvasBoundsRef} className={`${styles.canvas} ${inspectorOpen && (selectedNode || selectedConnector) && panel === null ? styles.canvasWithInspector : ""}`} data-side-panel={exploring && !previewOpen && !panel} data-exploring={exploring} data-tool={tool} data-interaction={interactionName(interaction)} onDragOver={onCanvasDragOver} onDrop={onCanvasDrop} onDoubleClick={onCanvasDoubleClick} onPointerCancel={cancelPointerInteraction}>
        <ReactFlow<EditorNode, Edge> className={styles.reactFlow} nodes={previewNodes} edges={previewEdges} nodeTypes={nodeTypes} onInit={setInstance} onNodesChange={onNodesChange} onConnect={onConnect} onConnectStart={onConnectStart} onConnectEnd={onConnectEnd} onNodeClick={onCanvasNodeClick} onNodeMouseEnter={onCanvasNodeMouseEnter} onNodeMouseLeave={onCanvasNodeMouseLeave}
          onNodeDoubleClick={(_, node) => { if (readOnly || tool !== "select") return; selectOnly(node.id); if (node.type === "semantic") { dispatchInteraction({ type: "begin-node-rename", id: node.id }); setInspectorOpen(false); } else if (["text", "sticky-note"].includes((node.data as PrimitiveFlowNode["data"]).primitive.kind)) { activatePrimitiveTextEdit(node.id); } else { setInspectorOpen(true); } }}
          onEdgeClick={(_, edge) => { if (!readOnly && tool === "eraser") removeById(edge.id, true); else { selectOnly(edge.id); setInspectorOpen(false); if (exploring) setExploreFocus({ componentIds: [edge.source, edge.target], flowIds: [edge.id] }); } }}
          onEdgeDoubleClick={(_, edge) => { if (readOnly) return; selectOnly(edge.id); setInspectorOpen(true); }}
          onNodeDragStart={() => { if (!readOnly) setDragSnapshot(structuredClone(diagram)); }} onNodeDragStop={finishNodeDrag} onPaneClick={onPaneClick} onPointerMove={updateDrawing} onPointerDown={startDrawing} onPointerUp={finishDrawing} onLostPointerCapture={() => { if (strokePointer.current !== null) cancelPointerInteraction(); }} onMove={(_, viewport) => setZoom((current) => current === Math.round(viewport.zoom * 100) ? current : Math.round(viewport.zoom * 100))} onMoveEnd={(_, viewport) => saveViewport(viewport)} panOnDrag={tool === "pan" || readOnly} panActivationKeyCode="Space" nodesDraggable={!readOnly && tool === "select" && editingTextId === null} nodesConnectable={!readOnly && (tool === "select" || tool === "connect" || tool === "line" || tool === "arrow")} elementsSelectable={tool === "select" || readOnly} selectionOnDrag={!readOnly && tool === "select"} selectionMode={SelectionMode.Partial} multiSelectionKeyCode="Shift" deleteKeyCode={null} snapToGrid={false} fitView={!initialRecovery?.revision && !initialDiagram.connectors.length && (diagram.nodes.length > 0 || diagram.primitives.length > 0)} fitViewOptions={{ padding: .18, maxZoom: 1 }} defaultViewport={diagram.viewport} minZoom={.15} maxZoom={2.5}>
          {previewOpen && <PreviewGuides key={previewStep?.arc?.connector.id ?? previewStep?.to.id ?? "overview"} step={previewStep} nodes={canvasNodes} />}
          <FreehandPreview ref={freehandPreview} active={tool === "freehand" && !readOnly} />
          {scenarioIR && <ScenarioPanel ir={scenarioIR} diagram={diagram} traceability={traceabilityBase.current} readOnly={readOnly} onFrame={setScenarioFrame} previewRef={scenarioPreview} onClose={() => setShowScenarios(false)} onSave={() => commit((current) => {
            const proposals = seedPatternScenarios(architectureIRFromDiagram(current, irBase.current), traceabilityBase.current).slice(0, 20 - (current.scenarios?.length ?? 0));
            return proposals.length ? { ...current, scenarios: [...(current.scenarios ?? []), ...proposals] } : current;
          })} />}
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="color-mix(in srgb, var(--border-strong) 58%, transparent)" />
          <ConnectorLabels labels={connectorLabels} selectedId={selectedId} activeId={activeArc?.connector.id} focusedIds={focused ? activeFocus.flowIds : undefined} />
          {maskBounds && <svg width="0" height="0" className={styles.previewMask} aria-hidden="true" data-flow-preview-mask>
            <defs><mask id={previewMaskId} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" {...maskBounds}>
              <rect {...maskBounds} fill="white" />
              {maskBoxes.map(({ x, y, width, height }, index) => <rect key={index} x={x - 2} y={y - 2} width={width + 4} height={height + 4} fill="black" />)}
            </mask></defs>
          </svg>}
          {showMiniMap && !previewOpen && <MiniMap pannable zoomable bgColor="var(--surface)" maskColor="color-mix(in srgb, var(--bg) 74%, transparent)" nodeColor={(node) => node.type === "semantic" ? categoryMeta[(node.data as SemanticFlowNode["data"]).component.category].color : "var(--text-secondary)"} />}
        </ReactFlow>
        {chatBusy && !readOnly && !previewOpen && !showScenarios && <div className={styles.canvasActivity} data-chat-open={chatVisible}>
          <ArchitectureActivity kind="proposal" message="Preparing a canvas change…" />
        </div>}
      </div>
      {exploreIR && !panel && !showScenarios && <ExplorePanel key={JSON.stringify(exploreIR)} ir={exploreIR} traceability={traceabilityBase.current} selectedId={selectedId} onFocus={focusExplore} />}
      {!readOnly && !panel && !diagram.nodes.length && !diagram.primitives.length && tool === "select" && !pendingComponentType && <div className={styles.emptyCanvas}>
        <Boxes size={24} aria-hidden="true" />
        <strong>Start your architecture</strong>
        <p>Add a component or pick a drawing tool.</p>
        <button onClick={() => setPanel("components")}>Browse components</button>
      </div>}
      <div className={styles.mobileNotice}>Mobile light-edit mode: pan, zoom, select and edit labels. Use desktop for drawing and connection creation.</div>
      {!readOnly && <><input ref={imageInputRef} className={styles.visuallyHidden} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" onChange={(event) => { addImage(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} /><div className={styles.toolbar} aria-label="Canvas tools">{toolbar.map((item, index) => { const isDrawingFreehand = item.tool === "freehand" && drawDraft?.kind === "freehand"; const label = isDrawingFreehand ? "Drawing freehand — release to finish" : item.label; return <span key={item.tool} style={{ display: "contents" }}>{index === 3 || index === 7 || index === 9 ? <span className={styles.toolDivider} /> : null}<button className={`${styles.tool} ${tool === item.tool ? styles.toolActive : ""} ${isDrawingFreehand ? styles.toolDrawing : ""}`} title={label} data-tooltip={label} aria-label={label} aria-pressed={tool === item.tool} onClick={() => activateTool(item.tool)}>{item.icon}</button></span>; })}<span className={styles.toolDivider} /><button className={styles.tool} title="Add image" data-tooltip="Add image" aria-label="Add image" onClick={() => imageInputRef.current?.click()}><ImagePlus size={17} /></button><button className={`${styles.tool} ${panel === "components" ? styles.toolActive : ""}`} title="Components (N)" data-tooltip="Components (N)" aria-label="Open semantic components" aria-pressed={panel === "components"} onClick={() => setPanel(panel === "components" ? null : "components")}><Boxes size={18} /></button></div><div className={styles.toolHint} role="status" aria-live="polite" data-interaction={interactionName(interaction)}>{toolHint}</div></>}
      {!readOnly && tool === "arrow" && <div className={styles.arrowPicker} role="group" aria-label="Arrow style"><button className={arrowStyle === "end" ? styles.pickerActive : ""} aria-label="End arrow" onClick={() => setArrowStyle("end")}>→</button><button className={arrowStyle === "start" ? styles.pickerActive : ""} aria-label="Start arrow" onClick={() => setArrowStyle("start")}>←</button><button className={arrowStyle === "both" ? styles.pickerActive : ""} aria-label="Both-end arrow" onClick={() => setArrowStyle("both")}>↔</button><button className={arrowStyle === "none" ? styles.pickerActive : ""} aria-label="Headless arrow" onClick={() => setArrowStyle("none")}>—</button><span className={styles.bottomDivider} />{(["solid", "dashed", "dotted"] as const).map((texture) => <button key={texture} className={arrowTexture === texture ? styles.pickerActive : ""} aria-label={`${texture} arrow`} onClick={() => setArrowTexture(texture)}>{texture === "solid" ? "━" : texture === "dashed" ? "┄" : "┈"}</button>)}</div>}
      {!readOnly && selectedPrimitive?.kind === "text" && <div className={styles.textFormatBar} role="group" aria-label="Text formatting"><button aria-label="Decrease font size" onClick={() => updateSelectedPrimitiveStyle({ fontSize: String(Math.max(12, Number(selectedPrimitive.style.fontSize ?? 20) - 2)) })}>A−</button><span>{selectedPrimitive.style.fontSize ?? "20"} px</span><button aria-label="Increase font size" onClick={() => updateSelectedPrimitiveStyle({ fontSize: String(Math.min(48, Number(selectedPrimitive.style.fontSize ?? 20) + 2)) })}>A+</button><span className={styles.bottomDivider} />{(["hand", "sans", "serif", "mono"] as const).map((font) => <button key={font} className={selectedPrimitive.style.fontFamily === font || (!selectedPrimitive.style.fontFamily && font === "sans") ? styles.pickerActive : ""} aria-label={`${font} font`} onClick={() => updateSelectedPrimitiveStyle({ fontFamily: font })}>{font === "hand" ? "✎" : font === "sans" ? "Aa" : font === "serif" ? "Ag" : "<>"}</button>)}<span className={styles.bottomDivider} /><button className={selectedPrimitive.style.fontWeight === "bold" ? styles.pickerActive : ""} aria-label="Bold text" onClick={() => updateSelectedPrimitiveStyle({ fontWeight: selectedPrimitive.style.fontWeight === "bold" ? "normal" : "bold" })}><Bold size={14} /></button><button className={selectedPrimitive.style.fontStyle === "italic" ? styles.pickerActive : ""} aria-label="Italic text" onClick={() => updateSelectedPrimitiveStyle({ fontStyle: selectedPrimitive.style.fontStyle === "italic" ? "normal" : "italic" })}><Italic size={14} /></button><button className={selectedPrimitive.style.textDecoration === "underline" ? styles.pickerActive : ""} aria-label="Underline text" onClick={() => updateSelectedPrimitiveStyle({ textDecoration: selectedPrimitive.style.textDecoration === "underline" ? "none" : "underline" })}><Underline size={14} /></button><label title="Text color"><span className={styles.textColorSwatch} style={{ background: selectedPrimitive.style.color ?? "#111827" }} /><input type="color" aria-label="Text color" value={selectedPrimitive.style.color ?? "#111827"} onChange={(event) => updateSelectedPrimitiveStyle({ color: event.target.value })} /></label></div>}
      {!readOnly && selectedNodeIds.length > 0 && <div className={styles.layerControls} role="group" aria-label="Selection actions"><span className={styles.selectionCount} aria-live="polite">{selectedNodeIds.length} selected</span>{selectedNode && selectedNodeIds.length === 1 && <button aria-label="Edit node style" title="Edit node style" data-tooltip="Edit node style" onClick={() => setInspectorOpen(true)}><SlidersHorizontal size={15} /></button>}<button aria-label="Bring to front" title="Bring to front" data-tooltip="Bring to front" onClick={() => moveSelectedLayer("front")}><BringToFront size={15} /></button><button aria-label="Send to back" title="Send to back" data-tooltip="Send to back" onClick={() => moveSelectedLayer("back")}><SendToBack size={15} /></button><button aria-label="Clear selection" title="Clear selection" data-tooltip="Clear selection" onClick={() => selectOnly(null)}><X size={15} /></button></div>}
      <div className={styles.bottomBar}><button className={tool === "select" ? styles.bottomToolActive : ""} title="Pointer / select (V)" data-tooltip="Pointer / select (V)" aria-label="Pointer / select" aria-pressed={tool === "select"} onClick={() => activateTool("select")}><MousePointer2 size={15} /></button><button className={tool === "pan" ? styles.bottomToolActive : ""} title="Hand / pan (H)" data-tooltip="Hand / pan (H)" aria-label="Hand / pan" aria-pressed={tool === "pan"} onClick={() => activateTool("pan")}><Hand size={15} /></button><span className={styles.bottomDivider} /><button title={showMiniMap ? "Hide mini map" : "Show mini map"} data-tooltip={showMiniMap ? "Hide mini map" : "Show mini map"} aria-label="Toggle mini map" onClick={() => setShowMiniMap((current) => !current)}><MapIcon size={15} /></button><button title="Undo" data-tooltip="Undo" aria-label="Undo" onClick={undo} disabled={!past.length}><Undo2 size={15} /></button><button title="Redo" data-tooltip="Redo" aria-label="Redo" onClick={redo} disabled={!future.length}><Redo2 size={15} /></button><span className={styles.bottomDivider} /><button title="Zoom out" data-tooltip="Zoom out" aria-label="Zoom out" onClick={() => instance?.zoomOut()}><ZoomOut size={15} /></button><button className={styles.zoom} title="Fit canvas" data-tooltip="Fit canvas" onClick={() => instance?.fitView({ padding: .18, duration: 300, maxZoom: 1 })}>{zoom}%</button><button title="Zoom in" data-tooltip="Zoom in" aria-label="Zoom in" onClick={() => instance?.zoomIn()}><ZoomIn size={15} /></button></div>
      {diagram.nodes.length > 0 && <details className={styles.canvasOverview}>
        <summary>Architecture overview</summary>
        <div>
          <p>{diagram.nodes.length} components · {diagram.connectors.length} flows</p>
          {irBase.current?.intent.summary && <p>{irBase.current.intent.summary}</p>}
          {diagram.assumptions.length > 0 && <><strong>Assumptions</strong><ul>{diagram.assumptions.map((item) => <li key={item.id}>{item.text}</li>)}</ul></>}
        </div>
      </details>}
      {chatVisible && <CanvasAI turns={chatTurns} command={command} onCommand={setCommand} onSubmit={() => void requestChange()} onClose={() => setAiExpanded(false)} busy={chatBusy} balance={balance} />}
      {!readOnly && !chatVisible && <button className={styles.aiLauncher} onClick={() => { setPanel(null); setInspectorOpen(false); setAiExpanded(true); }} aria-label="Open AI architecture change" aria-expanded={false}><Sparkles size={15} /><span>Ask AI</span></button>}
      {panel === "components" && <aside className={`${styles.componentPalette} ${componentDetached ? styles.componentPaletteDetached : ""} ${draggingComponentPalette ? styles.componentPaletteMoving : ""}`} aria-label={quickInsertPosition ? "Connect a component" : "Semantic components"} style={componentDetached ? { left: componentPalettePosition.x, top: componentPalettePosition.y } : undefined}>
        <header className={styles.componentPaletteHeader}>
          <div className={styles.componentPaletteTitle}><strong>{quickInsertPosition ? "Connect a component" : "Component library"}</strong><span>{quickInsertPosition ? `From ${quickInsertSource?.name ?? "selected component"}` : `${nodeCatalog.length} available`}</span></div>
          <div className={styles.panelActions}>
            {componentDetached && <button className={styles.paletteMoveHandle} aria-label="Move components palette" title="Drag to move palette" onPointerDown={beginComponentPaletteDrag}><GripVertical size={16} /></button>}
            <button className={styles.close} title={componentDetached ? "Dock components" : "Detach components"} onClick={() => setComponentDetached((current) => !current)} aria-label={componentDetached ? "Dock components" : "Detach components"}><PanelRightClose size={14} /></button>
            <button className={styles.close} onClick={() => { setPanel(null); setQuickInsertPosition(null); dispatchInteraction({ type: "finish-connection" }); }} aria-label="Close components"><X size={14} /></button>
          </div>
        </header>
        {quickInsertPosition && <div className={styles.quickInsertNotice}>Pick a target to place it at the cursor and create a connection.</div>}
        <div className={styles.componentPaletteBody}>
          <nav className={styles.categoryRail} aria-label="Component categories">
            <button className={category === "all" ? styles.categoryRailActive : ""} onClick={() => setCategory("all")} aria-label={`Show all ${nodeCatalog.length} components`} title="All components"><span className={styles.categoryMarker} /><span>All</span><em>{nodeCatalog.length}</em></button>
            {categoryKeys.map((key) => { const meta = categoryMeta[key]; const count = nodeCatalog.filter((item) => item.category === key).length; return <button key={key} className={category === key ? styles.categoryRailActive : ""} onClick={() => setCategory(key)} aria-label={`Filter ${meta.label} components, ${count} available`} title={`${meta.label} · ${count} components`} style={{ "--category-color": meta.color } as React.CSSProperties}><span className={styles.categoryMarker} /><span>{meta.label}</span><em>{count}</em></button>; })}
          </nav>
          <section className={styles.componentResults} aria-label="Component results">
            <div className={styles.paletteSearch}><Search size={16} /><input ref={componentSearchRef} autoFocus value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") { if (search) setSearch(""); else { setPanel(null); setQuickInsertPosition(null); dispatchInteraction({ type: "finish-connection" }); } } if (event.key === "Enter" && filteredCatalog[0]) chooseComponent(filteredCatalog[0].semanticType); }} placeholder="Search components" aria-label="Search semantic components" /><kbd>⌘K</kbd></div>
            <div className={styles.resultSummary}><span>{filteredCatalog.length} result{filteredCatalog.length === 1 ? "" : "s"}</span><span>{quickInsertPosition ? "Select target" : "Click to place · drag to canvas"}</span></div>
            <div className={styles.componentResultList}>
              {componentGroups.map((group) => <section className={styles.componentGroup} key={group.key} aria-label={`${categoryMeta[group.key].label} components`}><h3 style={{ "--category-color": categoryMeta[group.key].color } as React.CSSProperties}><span />{categoryMeta[group.key].label}<em>{group.items.length}</em></h3>{group.items.map((item) => { const crop = figmaIconCrop[item.semanticType]; return <div key={item.semanticType} className={styles.componentResult} draggable data-component={item.semanticType} onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("application/buildrax-component", item.semanticType); }}><span className={styles.componentResultIcon}>{crop ? <span className={styles.componentFigmaIcon} aria-label={`${item.name} Figma SVG icon`} style={{ backgroundImage: "url(/icons/figma-node-icons.svg)", backgroundSize: "960px 407.33px", backgroundPosition: `${-crop.x * 2 / 3}px ${-crop.y * 2 / 3}px` }} /> : <span className={styles.componentOpenIcon} style={{ "--item-color": categoryMeta[item.category].color } as React.CSSProperties} aria-label={`${item.name} open-source icon`}><SemanticCatalogIcon semanticType={item.semanticType} /></span>}</span><button className={styles.componentResultMain} aria-label={`Place ${item.name} on canvas`} onClick={() => chooseComponent(item.semanticType)}><strong>{item.name}</strong><span>{item.description}</span><small>{categoryMeta[item.category].label}{item.defaultProtocols.length ? ` · ${item.defaultProtocols.join(" / ")}` : ""}</small></button><span className={styles.componentDragGrip} title={`Drag ${item.name} onto the canvas`} aria-label={`Drag ${item.name} onto the canvas`}><GripVertical size={16} /></span><button className={styles.componentPlaceAction} aria-label={`Place ${item.name}`} onClick={() => chooseComponent(item.semanticType)}>{quickInsertPosition ? "Connect" : "Place"}</button></div>; })}</section>)}
              {!filteredCatalog.length && <div className={styles.componentEmpty}><strong>No components found</strong><p>Try a different search term or reset the active category.</p><button onClick={() => { setSearch(""); setCategory("all"); }}>Reset results</button></div>}
            </div>
          </section>
        </div>
      </aside>}
      {showInspector && <aside className={styles.inspector} aria-label="Inspector"><div className={styles.panelHead}><div><strong>{selectedConnector ? "Connection" : "Inspector"}</strong><span>{selectedConnector ? "Flow properties" : selectedNode?.name}</span></div><button className={styles.close} onClick={() => setInspectorOpen(false)} aria-label="Close inspector"><X size={14} /></button></div><div className={styles.inspectorBody}>{readOnly && selectedNode ? <><ComponentEvidence node={selectedNode} product={templateId?.startsWith("case-study/")} /><p>{selectedNode.description.split("\nSource:")[0]}</p><strong>{selectedNode.technology || selectedNode.semanticType}</strong></> : selectedNode ? <><div className={styles.metaCard}>{categoryMeta[selectedNode.category].label} · {selectedNode.semanticType}<br />Version {diagram.version}</div><ComponentEvidence node={selectedNode} product={templateId?.startsWith("case-study/")} /><label className={styles.field}><span>Name</span><InspectorTextField key={`node:${selectedNode.id}:name:${selectedNode.name}`} value={selectedNode.name} maxLength={120} multiline={false} readOnly={readOnly} onCommit={(value) => updateSelected({ name: value })} /></label><label className={styles.field}><span>Description</span><InspectorTextField key={`node:${selectedNode.id}:description:${selectedNode.description}`} value={selectedNode.description} maxLength={600} multiline={true} readOnly={readOnly} onCommit={(value) => updateSelected({ description: value })} /></label><label className={styles.field}><span>Technology</span><InspectorTextField key={`node:${selectedNode.id}:technology:${selectedNode.technology}`} value={selectedNode.technology} maxLength={120} multiline={false} readOnly={readOnly} onCommit={(value) => updateSelected({ technology: value })} placeholder="Provider-neutral" /></label><label className={styles.field}><span>Provider</span><InspectorTextField key={`node:${selectedNode.id}:provider:${selectedNode.provider}`} value={selectedNode.provider} maxLength={120} multiline={false} readOnly={readOnly} onCommit={(value) => updateSelected({ provider: value })} placeholder="Not selected" /></label><div className={styles.appearanceEditor} aria-label="Node appearance"><strong>Appearance</strong><label>Preset<select aria-label="Node style preset" value={String(selectedNode.metadata.appearanceVariant ?? "card")} onChange={(event) => updateSelectedNodeAppearance({ appearanceVariant: event.target.value })}><option value="card">Card</option><option value="tinted">Tinted</option><option value="outline">Outline</option></select></label><label>Corners<select aria-label="Node corner radius" value={String(selectedNode.metadata.borderRadius ?? "16")} onChange={(event) => updateSelectedNodeAppearance({ borderRadius: event.target.value })}><option value="8">Compact</option><option value="16">Rounded</option><option value="24">Soft</option></select></label><label>Accent<input type="color" aria-label="Node accent color" value={typeof selectedNode.metadata.accentColor === "string" ? selectedNode.metadata.accentColor : categoryMeta[selectedNode.category].color} onChange={(event) => updateSelectedNodeAppearance({ accentColor: event.target.value })} /></label><label>Fill<input type="color" aria-label="Node fill color" value={typeof selectedNode.metadata.fillColor === "string" ? selectedNode.metadata.fillColor : "#ffffff"} onChange={(event) => updateSelectedNodeAppearance({ fillColor: event.target.value })} /></label><label>Depth<select aria-label="Node shadow" value={String(selectedNode.metadata.shadow ?? "soft")} onChange={(event) => updateSelectedNodeAppearance({ shadow: event.target.value })}><option value="none">Flat</option><option value="soft">Soft</option><option value="raised">Raised</option></select></label></div><button className={styles.dangerButton} onClick={removeSelected}>Delete component</button></> : selectedConnector ? <><div className={styles.metaCard}>{diagram.nodes.find((node) => node.id === selectedConnector.source)?.name ?? "Source"} → {diagram.nodes.find((node) => node.id === selectedConnector.target)?.name ?? "Target"}<br />Version {diagram.version}</div><label className={styles.field}><span>Connection type</span><select value={selectedConnector.type} onChange={(event) => updateSelectedConnector({ type: event.target.value as Diagram["connectors"][number]["type"] })}>{["http-rest", "grpc", "websocket", "async-message", "pub-sub", "event-stream", "database-read-write", "cache", "object-transfer", "model-inference", "vector-retrieval", "tool-call", "control-plane"].map((type) => <option key={type} value={type}>{type}</option>)}</select></label><label className={styles.field}><span>Route</span><select value={selectedConnector.routing} onChange={(event) => updateSelectedConnector({ routing: event.target.value as Diagram["connectors"][number]["routing"] })}><option value="orthogonal">Orthogonal</option><option value="curved">Curved</option><option value="straight">Straight</option></select></label><label className={styles.field}><span>Line texture</span><select value={selectedConnector.style} onChange={(event) => updateSelectedConnector({ style: event.target.value as Diagram["connectors"][number]["style"] })}><option value="solid">Solid</option><option value="dashed">Dashed</option><option value="dotted">Dotted</option></select></label><label className={styles.field}><span>Direction</span><select value={selectedConnector.direction} onChange={(event) => updateSelectedConnector({ direction: event.target.value as Diagram["connectors"][number]["direction"] })}><option value="unidirectional">One-way arrow</option><option value="bidirectional">Two-way arrows</option></select></label><label className={styles.field}><span>Label</span><InspectorTextField key={`flow:${selectedConnector.id}:label:${selectedConnector.label}`} value={selectedConnector.label} maxLength={120} readOnly={readOnly} onCommit={(value) => updateSelectedConnector({ label: value })} placeholder="Describe the relationship" /></label><label className={styles.field}><span>Protocol</span><InspectorTextField key={`flow:${selectedConnector.id}:protocol:${selectedConnector.protocol}`} value={selectedConnector.protocol} maxLength={80} readOnly={readOnly} onCommit={(value) => updateSelectedConnector({ protocol: value })} placeholder="HTTPS, gRPC, AMQP…" /></label><label className={styles.field}><span>Authentication</span><InspectorTextField key={`flow:${selectedConnector.id}:authentication:${selectedConnector.authentication}`} value={selectedConnector.authentication} maxLength={120} readOnly={readOnly} onCommit={(value) => updateSelectedConnector({ authentication: value })} placeholder="OAuth, mTLS, API key…" /></label><label className={styles.field}><span>Encryption</span><InspectorTextField key={`flow:${selectedConnector.id}:encryption:${selectedConnector.encryption}`} value={selectedConnector.encryption} maxLength={120} readOnly={readOnly} onCommit={(value) => updateSelectedConnector({ encryption: value })} placeholder="TLS 1.3" /></label><button className={styles.dangerButton} onClick={removeSelected}>Delete connection</button></> : null}</div></aside>}
      {panel === "patterns" && !readOnly && <PatternInsertPanel onInsert={addDesignPattern} onClose={() => setPanel(null)} />}
      {previewOpen && <FlowPreviewPanel
        key={featureMode ? "feature" : "whole"}
        initialWalk={startPreview && Boolean(resumeWalk?.walk) === featureMode ? resumeWalk : undefined}
        rememberWalk={rememberWalk}
        featureMode={featureMode}
        highLevelNodes={highLevelNodes} workflowGraph={workflowGraph} showComponents={componentFirst}
        diagram={diagram}
        summary={initialIR?.intent.summary === "Preserve the behavior represented by this architecture diagram." ? undefined : initialIR?.intent.summary}
        templateId={irBase.current.provenance.templateId}
        floating={previewFloating}
        wholeDiagram={previewWhole}
        onToggleDock={() => setPreviewFloating((current) => !current)}
        onToggleFraming={() => setPreviewWhole((current) => !current)}
        onStep={setPreviewStep}
        speed={previewSpeed}
        onSpeed={setPreviewSpeed}
        onPlaying={setPreviewPlaying}
        onClose={closeFlowPreview}
      />}
      {panel === "history" && <aside className={styles.sidePanel} aria-label="Version history"><div className={styles.panelHead}><strong>Version history</strong><button className={styles.close} onClick={() => setPanel(null)} aria-label="Close history"><X size={14} /></button></div><div className={styles.sidePanelBody}>{loadingPanel ? <p>Loading immutable history…</p> : versions.length ? <>{versions.map((item) => { const archived = [item.ir_state, item.presentation_state, item.diagram_state].includes("archived"); return <article className={styles.finding} key={item.version}><div className={styles.findingTop}><span>Version {item.version}</span><span>IR {item.ir_version}</span></div><p>{new Date(item.created_at).toLocaleString()} · {archived ? "Archived · opens on demand" : "Available now"}</p><button className={styles.topButton} disabled={readOnly || item.version === diagram.version || loadingPanel} onClick={() => void restoreVersion(item.version)}><RotateCcw size={14} />{item.version === diagram.version ? "Current version" : "Restore as new head"}</button></article>; })}</> : <p>No version history is available yet.</p>}</div></aside>}
      {(panel === "review" || panel === "export") && <aside className={styles.sidePanel} aria-label={panel === "review" ? "Architecture review" : "Handoff to coding agent"}>
        <div className={styles.panelHead}>
          <div><strong>{panel === "review" ? "Architecture review" : "Handoff to coding agent"}</strong><span>Architecture v{diagram.version}</span></div>
          <button className={styles.close} onClick={() => setPanel(null)} aria-label="Close panel"><X size={16} /></button>
        </div>
        <div className={styles.sidePanelBody}>
          {panel === "review" ? loadingPanel ? <p role="status">Reviewing architecture…</p> : <>
            <p className={styles.panelIntro}>Check the findings and decide which changes to apply.</p>
            {reviews.length ? reviews.map((finding) => <article className={styles.finding} key={finding.id}>
              <div className={`${styles.findingTop} ${styles[`severity_${finding.severity}`]}`}><span>{finding.lens}</span><span>{finding.severity}</span></div>
              <strong>{finding.recommendation}</strong><p>{finding.rationale}</p>
            </article>) : <p className={styles.panelEmpty}>No findings to show for this version.</p>}
          </> : <>
            <AgentConnection diagramId={diagram.id} version={diagram.version} getSnapshot={async () => ({
              brief: await formatHandoffBrief(),
              architecture: JSON.stringify(architectureIRFromDiagram(diagram, irBase.current), null, 2),
              notes: docs,
            })} />
            <section className={styles.handoffIntro}>
              <h3>Implementation brief</h3>
              <p>Give your coding agent the current architecture, decisions, and open questions.</p>
              <div className={styles.handoffActions}>
                <button className={styles.handoffPrimary} onClick={copyAgentHandoff}><Copy size={15} /> Copy starter prompt</button>
                <button className={styles.topButton} onClick={() => void exportFile("markdown")}><Download size={15} /> Download brief</button>
              </div>
            </section>
            <h3>Diagram exports</h3>
            {(["png", "svg", "json", "mermaid"] as const).map((format) => <button className={styles.componentItem} key={format} onClick={() => void exportFile(format)}>
              <span className={styles.componentCode} style={{ "--item-color": "var(--text-secondary)" } as React.CSSProperties}>{format.slice(0, 3).toUpperCase()}</span>
              <span className={styles.componentText}><strong>{format.toUpperCase()}</strong><span>{format === "png" || format === "svg" ? "Current canvas view" : "Validated semantic model"}</span></span><Download size={14} />
            </button>)}
          </>}
        </div>
      </aside>}
      {panel === "docs" && <aside className={`${styles.documentWorkspace} ${documentView === "document" ? styles.documentFocus : ""}`} aria-label="Documentation workspace">
        <div className={styles.panelHead}>
          <div><strong>Documentation</strong><span className={styles.documentStatus}>{persisted ? `Document v${documentVersion} · ${documentCloudState === "saved" ? "saved" : documentCloudState}` : "Local draft"} · architecture v{diagram.version}</span></div>
          <div className={styles.panelActions}>
            {!readOnly && <button className={styles.close} title="Generate a document from the canvas" aria-label="Generate document" onClick={() => void generateDocs()} disabled={loadingPanel}><Sparkles size={14} /></button>}
            {!readOnly && persisted && <button className={styles.close} title="Save document" data-tooltip="Save a new immutable document version" aria-label="Save document" onClick={() => void saveDocument()} disabled={documentCloudState === "saving" || cloudSave.state !== "saved"}><Save size={14} /></button>}
            <button className={styles.close} title="Copy documentation" data-tooltip="Copy document as Markdown" aria-label="Copy documentation" onClick={() => void copyDocumentation()}><Copy size={14} /></button>
            <button className={styles.close} title="Export Markdown" data-tooltip="Download document as Markdown" aria-label="Export Markdown" onClick={() => downloadText(docs || formatArchitectureBrief(), safeFilename(diagram.title, "md"), "text/markdown")}><Download size={14} /></button>
            <button className={styles.close} title="Close documentation" data-tooltip="Close documentation" aria-label="Close documentation" onClick={() => setPanel(null)}><X size={14} /></button>
          </div>
        </div>
        <div className={styles.documentToolbar} aria-label="Document view and formatting">
          <div className={styles.documentSegmented} role="group" aria-label="Documentation view">
            <button aria-label="Document view" data-tooltip="Show a wide document workspace" className={documentView === "document" ? styles.documentSelected : ""} onClick={() => setDocumentView("document")}>Document</button>
            <button aria-label="Split document and canvas view" data-tooltip="Keep document and canvas visible" className={documentView === "both" ? styles.documentSelected : ""} onClick={() => setDocumentView("both")}>Both</button>
            <button aria-label="Canvas view" data-tooltip="Return to the full canvas" onClick={() => setPanel(null)}>Canvas</button>
          </div>
          <div className={styles.documentSegmented} role="group" aria-label="Documentation mode">
            <button aria-label="Write document" data-tooltip="Edit the Markdown source" className={documentMode === "edit" ? styles.documentSelected : ""} onClick={() => setDocumentMode("edit")}>Write</button>
            <button aria-label="Read document" data-tooltip="Preview the formatted document" className={documentMode === "preview" ? styles.documentSelected : ""} onClick={() => setDocumentMode("preview")}>Read</button>
          </div>
        </div>
        {!readOnly && <div className={styles.documentQuickActions} role="toolbar" aria-label="Markdown insert tools">
          <button aria-label="Heading" title="Heading" data-tooltip="Insert a level-two heading" onClick={() => insertDocumentation("## Heading")}>H</button>
          <button aria-label="Bold" title="Bold" data-tooltip="Bold the selected text" onMouseDown={(event) => event.preventDefault()} onClick={() => wrapDocumentation("**", "**", "bold text")}><Bold size={14} /></button>
          <button aria-label="Italic" title="Italic" data-tooltip="Italicize the selected text" onMouseDown={(event) => event.preventDefault()} onClick={() => wrapDocumentation("_", "_", "italic text")}><Italic size={14} /></button>
          <button aria-label="Quote" title="Quote" data-tooltip="Insert a decision callout" onClick={() => insertDocumentation("> Callout or important decision")}>❝</button>
          <button aria-label="Bulleted list" title="Bulleted list" data-tooltip="Insert a bulleted list" onClick={() => insertDocumentation("- List item") }><List size={14} /></button>
          <button aria-label="Numbered list" title="Numbered list" data-tooltip="Insert a numbered list" onClick={() => insertDocumentation("1. First item") }><ListOrdered size={14} /></button>
          <button aria-label="Task list" title="Task list" data-tooltip="Insert an interactive checklist" onClick={() => insertDocumentation("- [ ] Task") }><CheckSquare size={14} /></button>
          <button aria-label="Insert table" title="Insert table" data-tooltip="Insert a Markdown table" onClick={() => insertDocumentation("| Column | Value |\n| --- | --- |\n| Item | Details |")}>▦</button>
          <button aria-label="Add table row" title="Add table row" data-tooltip="Add a row to the first table" onClick={() => updateFirstTable((rows) => [...rows, Array.from({ length: rows[0]?.length ?? 2 }, () => "Value")])}>+R</button>
          <button aria-label="Add table column" title="Add table column" data-tooltip="Add a column to the first table" onClick={() => updateFirstTable((rows) => rows.map((row, index) => [...row, index === 0 ? "Column" : "Value"]))}>+C</button>
          <button aria-label="Code block" title="Code block" data-tooltip="Insert a TypeScript code block" onClick={() => insertDocumentation("```typescript\n// implementation note\n```") }><Code2 size={14} /></button>
          <button aria-label="Divider" title="Divider" data-tooltip="Insert a section divider" onClick={() => insertDocumentation("---")}>—</button>
          <button aria-label="Embed live canvas" title="Embed live canvas" data-tooltip="Embed a live, synchronized canvas summary" onClick={() => insertDocumentation(":::buildrax-canvas\n:::")}>⌘</button>
          <button aria-label="Insert Mermaid diagram" title="Insert Mermaid diagram" data-tooltip="Insert the semantic architecture as Mermaid diagram code" onClick={() => insertDocumentation(`\`\`\`mermaid\n${semanticMermaid}\n\`\`\``)}>◈</button>
          <button aria-label="Link selected canvas node" title="Link selected canvas node" data-tooltip={selectedNode ? `Link ${selectedNode.name}` : "Select a canvas component before linking"} disabled={!selectedNode} onClick={() => selectedNode && insertDocumentation(`:::buildrax-node\n${selectedNode.id}\n:::`)}>↗</button>
          <button aria-label="Add document image" title="Add document image" data-tooltip="Embed an image up to 2 MB" onClick={() => documentImageInputRef.current?.click()}><ImagePlus size={14} /></button>
        </div>}
        {!readOnly && <input ref={documentImageInputRef} className={styles.visuallyHidden} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" onChange={(event) => { addDocumentImage(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />}
        <div className={styles.documentBody}>
          {loadingPanel ? <p>Preparing version {diagram.version}…</p> : documentMode === "edit" ? <><textarea ref={documentInputRef} readOnly={readOnly} className={styles.documentEditor} aria-label="Documentation editor" value={docs} onChange={(event) => { documentSource.current = "user-edit"; setDocs(event.target.value); }} placeholder="# Architecture decision\n\nWrite in Markdown, or type / for quick insert." />
            {!readOnly && slashMatch && <div className={styles.slashMenu} role="menu" aria-label="Slash commands">{[
              ["heading", "## Heading"], ["table", "| Column | Value |\n| --- | --- |\n| Item | Details |"], ["callout", "> Important callout"], ["code", "```typescript\n// code\n```"], ["divider", "---"], ["diagram", ":::buildrax-canvas\n:::"], ["mermaid", `\`\`\`mermaid\n${semanticMermaid}\n\`\`\``],
            ].filter(([name]) => name.includes(slashQuery)).map(([name, template]) => <button key={name} role="menuitem" onClick={() => insertDocumentation(template)}><strong>/{name}</strong><span>Insert {name}</span></button>)}</div>}</> : <article className={styles.docs}>{docs ? <><div className={styles.docsMeta}>Version {diagram.version} · {diagram.nodes.length} components · {diagram.connectors.length} connectors</div>{documentBlocks(docs, diagram, focusDocumentNode)}</> : <p>Write a Markdown document, or use AI draft from canvas to create a version-bound brief.</p>}</article>}
        </div>
        {!readOnly && <div className={styles.documentAiBar}><Sparkles size={14} /><input aria-label="AI document prompt" title="Describe the documentation section to draft" value={documentPrompt} onChange={(event) => setDocumentPrompt(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void draftDocumentationFromCanvas(); }} placeholder="Draft an implementation note from this canvas…" /><button data-tooltip="Draft from the current diagram" aria-label="Draft documentation from canvas" onClick={() => void draftDocumentationFromCanvas()} disabled={loadingPanel}>Draft</button></div>}
      </aside>}
      {tool === "sticky-note"
        ? <div className={`${styles.assumptions} ${styles.stickyPlacementStatus}`} role="status">Choose where to place the sticky note.</div>
        : message && <button className={`${styles.assumptions} ${styles.editorMessage}`} onClick={() => setMessage("")} role="status">{message}</button>}
    </main>
    {pendingReference && dismissedClone !== pendingReference.template.id && <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="clone-title"><div className={styles.modal}>
      <h2 id="clone-title">Add {pendingReference.template.name}</h2><p>{accessReadOnly ? "Create a new copy combining this reference with " : "Add this reference to "}{diagram.title}.</p>
      {cloneError && <p role="alert">{cloneError}</p>}
      <div className={styles.modalActions}><Button variant="tertiary" onClick={clearReferenceClone}>Cancel</Button><Button disabled={cloning} onClick={cloneIntoCanvas}>{accessReadOnly ? "Create combined copy" : "Add to canvas"}</Button></div>
    </div></div>}
    {showSaveGate && <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="save-title"><div className={styles.modal}><LockKeyhole size={22} /><h2 id="save-title">Save your architecture</h2><p>Create a free workspace to preserve this diagram, its documentation and AI review. Your local draft remains intact if you cancel.</p><div className={styles.modalActions}><Button variant="tertiary" onClick={() => setShowSaveGate(false)}>Keep working locally</Button><ButtonLink href={`/sign-in?next=${encodeURIComponent(`/draft/${diagram.id}?migrate=1`)}`}>Continue to sign in</ButtonLink></div></div></div>}
    {changePlan && <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="change-title"><div className={styles.modal}>
      <Bot size={22} /><h2 id="change-title">Preview architecture change</h2><p>Review the proposed changes. You can undo them together after applying.</p>
      <div className={styles.diff}>
        {changePlan.addedNodes.length > 0 && <div className={styles.diffRow}><span>Components added</span><strong>{changePlan.addedNodes.length}</strong></div>}
        {changePlan.changedNodes.length > 0 && <div className={styles.diffRow}><span>Components changed</span><strong>{changePlan.changedNodes.length}</strong></div>}
        {changePlan.removedNodeIds.length > 0 && <div className={styles.diffRow}><span>Components removed</span><strong>{changePlan.removedNodeIds.length}</strong></div>}
        {changePlan.addedConnectors.length > 0 && <div className={styles.diffRow}><span>Connections added</span><strong>{changePlan.addedConnectors.length}</strong></div>}
        {removedConnectionCount > 0 && <div className={styles.diffRow}><span>Connections removed</span><strong>{removedConnectionCount}</strong></div>}
      </div>
      {changePlan.warnings.map((warning) => <p key={warning}>{warning}</p>)}
      <div className={styles.modalActions}><Button variant="tertiary" onClick={() => setChangePlan(null)}>Cancel</Button><Button onClick={applyChangePlan}>Apply change</Button></div>
    </div></div>}
  </div>;
}

function DesignViewer(props: EditorProps) {
  const [resumeWalk,setResumeWalk] = useState<PreviewPosition | undefined>(props.resumeWalk);
  const lastWalk = useRef<PreviewPosition | undefined>(undefined);
  const rememberWalk = useCallback((position:PreviewPosition)=>{lastWalk.current=position;},[]);
  const [components, setComponents] = useState(Boolean(props.componentFirst));
  const [preview, setPreview] = useState(Boolean(props.startPreview));
  const diagram = useMemo(() => components ? detailedDiagram(props.initialDiagram, props.initialIR) : props.initialDiagram, [components, props.initialDiagram, props.initialIR]);
  const ir = useMemo(() => {
    if (!components) return props.initialIR;
    if (props.initialIR?.componentDesign) return componentViewIR(props.initialIR);
    return architectureIRFromDiagram(diagram, props.initialIR);
  }, [components, diagram, props.initialIR]);
  return <ReactFlowProvider key={components ? "components" : "highLevel"}>
    <ArchitectureEditorInner {...props} highLevelNodes={props.initialDiagram.nodes} resumeWalk={resumeWalk} rememberWalk={rememberWalk} workflowGraph={props.initialIR?.componentDesign} readOnly initialDiagram={diagram} initialIR={ir} componentFirst={components} startPreview={preview}
      onView={(view, playing) => { setResumeWalk(playing ? lastWalk.current : undefined); setPreview(playing); setComponents(view === "components"); }} />
  </ReactFlowProvider>;
}

export function ArchitectureEditor(props: EditorProps) {
  if (!props.startedBlank && (props.initialDiagram.nodes.length || props.initialDiagram.primitives.length)) {
    const origin = props.initialIR?.provenance.templateId;
    if (isReferenceDesign(origin) || (origin === repositoryImportId && !props.initialIR?.componentDesign)) {
      return <ReactFlowProvider><ArchitectureEditorInner {...props} readOnly /></ReactFlowProvider>;
    }
    return <DesignViewer key={props.initialDiagram.id} {...props} />;
  }
  if (props.readOnly) return <ReactFlowProvider><ArchitectureEditorInner {...props} /></ReactFlowProvider>;
  if (props.persisted && props.recoveryScope?.kind !== "account") return <p role="alert">An authenticated workspace is required to open local recovery.</p>;
  const scope = props.recoveryScope ?? { kind: "guest" as const };
  return <EditorRecoveryGate key={recoveryKey(scope, props.initialDiagram.id)} diagram={props.initialDiagram} ir={props.initialIR} traceability={props.initialTraceability} irVersion={props.initialIrVersion} document={props.initialDocument} scope={scope}>
    {(record) => <ReactFlowProvider><ArchitectureEditorInner {...props} initialDiagram={record.diagram} initialIR={record.architecture.ir} initialTraceability={record.architecture.traceability} initialIrVersion={record.architecture.irVersion} initialRecovery={record} recoveredUnsynced={props.persisted && JSON.stringify(record.diagram) !== JSON.stringify(props.initialDiagram)} /></ReactFlowProvider>}
  </EditorRecoveryGate>;
}
