import { createConnector, createDiagram, createNode } from "@/lib/domain/factory";
import { diagramSchema } from "@/lib/domain/schema";
import type { DiagramTemplate } from "@/lib/domain/templates";
import { additionalRecipes } from "./additional-recipes";

const azure = "https://learn.microsoft.com/en-us/azure/architecture";
const isolation = "https://docs.aws.amazon.com/whitepapers/latest/saas-architecture-fundamentals/tenant-isolation.html";
const worker = `${azure}/guide/architecture-styles/web-queue-worker`;
const events = `${azure}/guide/architecture-styles/event-driven`;

export type TemplateSource = { title: string; url: string; discussionUrl?: string };
export type MarketplaceTemplate = DiagramTemplate & {
  sources?: TemplateSource[];
  refreshedAt?: string;
  signalScore?: number;
  saas?: boolean;
};

type Leg = [type: string, name: string, relation: string];
export type Recipe = {
  id: string;
  name: string;
  category: string;
  description: string;
  assumption: string;
  source: TemplateSource;
  path: Leg[];
  extension: Leg;
  extensionFrom?: number;
  extensionAssumption: string;
  theme: string;
};
const source = (title: string, url: string) => ({ title, url });

const initialRecipes: Recipe[] = [
  { id: "tenant-provisioning", name: "Tenant onboarding", category: "SaaS foundations", description: "Provision a workspace and track setup from signup to activation.", assumption: "Provisioning must be idempotent per workspace.", source: source("AWS · SaaS control plane", "https://docs.aws.amazon.com/prescriptive-guidance/latest/patterns/manage-tenants-across-multiple-saas-products-on-a-single-control-plane.html"), path: [["workflow-engine", "Provisioning workflow", "Start setup"], ["relational-database", "Tenant directory", "Record workspace state"]], extension: ["audit-log", "Provisioning audit log", "Record operator actions"], extensionFrom: 0, extensionAssumption: "Record creation, retry and cancellation as separate audit events.", theme: "multi tenant SaaS" },
  { id: "pooled-saas", name: "Pooled tenant isolation", category: "SaaS foundations", description: "Run customers on shared infrastructure with a tenant-scoped data path.", assumption: "Tenant context must come from verified identity and be enforced on every read and write.", source: source("AWS · Tenant isolation", isolation), path: [["policy-engine", "Tenant authorization", "Authorize tenant scope"], ["relational-database", "Tenant-scoped database", "Enforce row scope"]], extension: ["audit-log", "Access audit", "Record access decisions"], extensionAssumption: "Keep tenant IDs in audit events and exclude private record contents.", theme: "multi tenant SaaS" },
  { id: "regional-cells", name: "Regional SaaS deployment cells", category: "SaaS foundations", description: "Route tenants to independent deployments and regional data stores.", assumption: "Each tenant has an assigned cell and a documented migration path.", source: source("Azure · Deployment stamps", `${azure}/patterns/deployment-stamp`), path: [["microservice", "Regional application cell", "Route by tenant assignment"], ["relational-database", "Cell database", "Read and write regional data"]], extension: ["observability", "Cell health telemetry", "Report per-cell service health"], extensionFrom: 0, extensionAssumption: "Track incidents per cell so regional failures remain visible.", theme: "multi tenant SaaS" },
  { id: "usage-metering", name: "Usage-based billing", category: "Billing", description: "Collect customer usage, compensate for retries, and prepare billing records.", assumption: "Usage events have stable IDs and a documented billing window.", source: source("Stripe · Usage-based billing", "https://docs.stripe.com/billing/subscriptions/usage-based"), path: [["event-stream", "Usage event stream", "Publish metered usage"], ["background-worker", "Usage aggregator", "Aggregate per tenant"], ["relational-database", "Billing ledger", "Commit billable totals"]], extension: ["dead-letter-queue", "Unprocessable usage", "Quarantine invalid usage"], extensionFrom: 1, extensionAssumption: "Replaying a quarantined event must preserve its original usage ID.", theme: "usage based billing" },
  { id: "subscription-entitlements", name: "Subscription entitlements", category: "Billing", description: "Turn subscription events into durable access decisions for paid features.", assumption: "Entitlement changes handle duplicate and out-of-order subscription events.", source: source("Stripe · Event webhooks", "https://docs.stripe.com/webhooks"), path: [["queue", "Subscription events", "Enqueue verified event"], ["background-worker", "Entitlement projector", "Update access state"], ["relational-database", "Entitlement store", "Persist grants"]], extension: ["retry-queue", "Entitlement retry queue", "Retry failed grants"], extensionFrom: 1, extensionAssumption: "Retry transient failures without rolling back newer grants.", theme: "usage based billing" },
  { id: "webhook-delivery", name: "Reliable webhook delivery", category: "Integrations", description: "Deliver signed callbacks from a queue and retain exhausted deliveries for review.", assumption: "Each delivery has a unique identity, bounded retries, and a receiver timeout.", source: source("Azure · Tenant integration", `${azure}/guide/multitenant/approaches/integration`), path: [["queue", "Callback delivery queue", "Enqueue callback"], ["background-worker", "Signing and delivery worker", "Deliver tenant callback"], ["dead-letter-queue", "Failed deliveries", "Retain exhausted attempts"]], extension: ["observability", "Delivery metrics", "Measure delivery outcomes"], extensionFrom: 1, extensionAssumption: "Track time-to-delivery and failure rate by destination without storing secret headers.", theme: "webhook architecture" },
  { id: "audit-event-history", name: "Workspace audit history", category: "Operations", description: "Record workspace actions and build a searchable projection for operators.", assumption: "The append-only ledger has a retention policy and restricted access.", source: source("Azure · Event sourcing", `${azure}/patterns/event-sourcing`), path: [["event-stream", "Workspace audit events", "Append workspace action"], ["background-worker", "Audit projector", "Build searchable history"], ["search-index", "Audit search index", "Index redacted events"]], extension: ["object-storage", "Audit retention archive", "Archive retained events"], extensionFrom: 1, extensionAssumption: "Document who can retrieve archives and how deletion requirements are fulfilled.", theme: "event driven architecture" },
  { id: "reporting-exports", name: "Asynchronous report exports", category: "Operations", description: "Queue report generation and store the completed export for later download.", assumption: "Download authorization is checked against the original request’s tenant.", source: source("Azure · Web-queue-worker", worker), path: [["queue", "Report jobs", "Queue export"], ["background-worker", "Report builder", "Build tenant report"], ["object-storage", "Completed exports", "Store report file"]], extension: ["retry-queue", "Report retry queue", "Retry transient failures"], extensionFrom: 1, extensionAssumption: "Use the report request ID to avoid publishing several copies after retries.", theme: "background jobs queue" },
  { id: "document-processing", name: "Document processing SaaS", category: "Operations", description: "Process uploaded documents in background jobs and save versioned results.", assumption: "Set file limits and apply the same tenant scope to input and output files.", source: source("Azure · Web-queue-worker", worker), path: [["queue", "Processing jobs", "Queue document ID"], ["background-worker", "Document processor", "Transform and validate files"], ["object-storage", "Document artifacts", "Store versioned output"]], extension: ["dead-letter-queue", "Failed processing jobs", "Retain failed inputs by reference"], extensionFrom: 1, extensionAssumption: "Keep file contents out of the dead-letter message and use a restricted object reference.", theme: "background jobs queue" },
  { id: "tenant-analytics", name: "Tenant product analytics", category: "Analytics", description: "Stream tenant events into a data warehouse for product reporting.", assumption: "Define which events and identifiers are permitted before collecting them.", source: source("Azure · Event-driven architecture", events), path: [["event-stream", "Product events", "Publish tenant event"], ["background-worker", "Event processor", "Validate and aggregate"], ["data-warehouse", "Tenant analytics warehouse", "Store reporting data"]], extension: ["schema-registry", "Event schema registry", "Validate event versions"], extensionFrom: 1, extensionAssumption: "Producers and consumers need a compatible event schema rollout plan.", theme: "event driven architecture" },
  { id: "api-quotas", name: "Tenant API quotas", category: "SaaS foundations", description: "Apply tenant-aware quotas and isolate noisy traffic at a policy boundary.", assumption: "Specify burst behavior and what happens when the quota store is unavailable.", source: source("Azure · Throttling guidance", "https://learn.microsoft.com/en-us/azure/well-architected/design-guides/throttling"), path: [["policy-engine", "Tenant quota policy", "Check tenant capacity"], ["key-value-store", "Rate counters", "Read and update quota"]], extension: ["observability", "Quota telemetry", "Record rejections and saturation"], extensionFrom: 0, extensionAssumption: "Separate tenant quota rejections from service-wide overload in metrics.", theme: "api rate limiting" },
  { id: "internal-knowledge", name: "Tenant knowledge search", category: "AI & search", description: "Retrieve tenant-scoped document passages for search results with source references.", assumption: "Filter retrieval by tenant and document access before sending context to inference.", source: source("Azure · Multitenant Foundry models", `${azure}/guide/multitenant/service/foundry-models`), path: [["retrieval-service", "Tenant retrieval", "Fetch permitted context"], ["vector-database", "Knowledge index", "Search tenant embeddings"]], extension: ["hosted-llm", "Answer generation", "Generate with authorized context"], extensionFrom: 0, extensionAssumption: "Include source IDs in responses and monitor per-tenant token usage.", theme: "retrieval augmented generation" },
];

export const coreDiscoveryThemes = [...new Set(initialRecipes.map(({ theme }) => theme))];
export const recipes = [...initialRecipes, ...additionalRecipes];

export function buildRecipe(recipe: Recipe, discussion?: TemplateSource): MarketplaceTemplate {
  const id = discussion ? `${recipe.id}-extended` : recipe.id;
  const name = discussion ? `${recipe.name} · extended` : recipe.name;
  const nodes = [
    createNode("browser", "client", "Workspace client", 0, 160),
    createNode("backend-service", "service", "Tenant API", 290, 160),
    ...recipe.path.map(([type, label], index) => createNode(type, `step-${index}`, label, 580 + index * 290, 160)),
  ];
  const connectors = [
    createConnector("entry", "client", "service", "http-rest", "Tenant request"),
    ...recipe.path.map(([type, , label], index) => {
      const target = nodes[index + 2];
      const flowType = type === "event-stream" ? "event-stream" : type === "object-storage" ? "object-transfer" : target.category === "data" ? "database-read-write" : target.category === "messaging" ? "async-message" : "control-plane";
      const transport = createConnector(`flow-${index}`, index ? `step-${index - 1}` : "service", target.id, flowType, label);
      return { ...transport, protocol: type === "hosted-llm" ? "HTTPS" : target.ports[0]?.protocols[0] ?? "" };
    }),
  ];
  if (discussion) {
    const [type, label, relation] = recipe.extension;
    nodes.push(createNode(type, "extension", label, 580, 380));
    const parent = recipe.extensionFrom === undefined ? "service" : `step-${recipe.extensionFrom}`;
    const flowType = type === "hosted-llm" ? "model-inference" : type.endsWith("queue") ? "async-message" : type === "object-storage" ? "object-transfer" : "control-plane";
    connectors.push({ ...createConnector("extension-flow", parent, "extension", flowType, relation), protocol: nodes.at(-1)?.ports[0]?.protocols[0] ?? "" });
  }
  const diagram = createDiagram(name, nodes, connectors);
  diagram.id = `template-${id}`;
  const assumptions = discussion ? [recipe.assumption, recipe.extensionAssumption] : [recipe.assumption];
  diagram.assumptions = assumptions.map((text, index) => ({ id: `assumption-${index}`, text, type: "general", confidence: .75, affectedObjects: [], edited: false }));
  return { id, name, category: recipe.category, description: recipe.description, diagram: diagramSchema.parse(diagram), sources: discussion ? [recipe.source, discussion] : [recipe.source], saas: true };
}

export const saasTemplates = recipes.map((recipe) => buildRecipe(recipe));
