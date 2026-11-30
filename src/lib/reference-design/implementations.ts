import type { ArchitectureNode, Connector } from "@/lib/domain/schema";

export const inferred = "Inferred implementation";
export const documented = "Publicly documented";

type ImplementationPart = {
  name: string;
  role: string;
  connection: Connector["type"];
  technology?: string;
  semanticType?: string;
};

type Implementation = {
  technology: string;
  source: string;
  part?: ImplementationPart;
};

const routes: Implementation = { technology: "Fastify", source: "https://fastify.dev/docs/latest/Reference/Routes/", part: { name: "Domain handler", role: "Apply the feature’s decision rules and prepare work for dependencies.", connection: "control-plane" } };
const gateway: Implementation = { technology: "Envoy", source: "https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/http/http_routing", part: { name: "Route and policy rules", role: "Match the incoming request and select the upstream destination.", connection: "control-plane" } };
const events: Implementation = { technology: "Apache Kafka", source: "https://kafka.apache.org/intro/", part: { name: "Topics and offsets", role: "Store events in order per partition so consumers can resume from a checkpoint.", connection: "event-stream" } };
const queue: Implementation = { technology: "RabbitMQ", source: "https://www.rabbitmq.com/docs/queues", part: { name: "Queue and acknowledgments", role: "Hold work until a consumer acknowledges it, then release the delivery.", connection: "async-message" } };
const relational: Implementation = { technology: "PostgreSQL", source: "https://www.postgresql.org/docs/current/indexes.html", part: { name: "Tables and indexes", role: "Keep the records, enforce their constraints, and support the expected lookups.", connection: "database-read-write" } };
const cache: Implementation = { technology: "Redis", source: "https://redis.io/docs/latest/develop/use-cases/cache-aside/", part: { name: "Keyspace and expiry", role: "Look up the scoped key, expire temporary values, and report a hit or miss.", connection: "cache" } };
const object: Implementation = { technology: "Amazon S3", source: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html", part: { name: "Bucket and object keys", role: "Store and retrieve file bytes by object key with the chosen access policy.", connection: "object-transfer" } };
const worker: Implementation = { technology: "Node.js worker", source: "https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop", part: { name: "Job handler", role: "Process a unit of work and record its outcome before acknowledging it.", connection: "control-plane" } };
const observer: Implementation = { technology: "OpenTelemetry Collector", source: "https://opentelemetry.io/docs/collector/", part: { name: "Telemetry pipeline", role: "Receive, process, and export signals to the configured monitoring back end.", connection: "control-plane" } };
const search: Implementation = { technology: "OpenSearch", source: "https://docs.opensearch.org/latest/query-dsl/", part: { name: "Index and query plan", role: "Filter and score candidate records against the requested criteria.", connection: "control-plane" } };
const frontend: Implementation = { technology: "React", source: "https://react.dev/learn", part: { name: "Screen state and request client", role: "Collect the user’s input and render loading, success, and failure states.", connection: "control-plane" } };
const temporal: Implementation = { technology: "Temporal", source: "https://docs.temporal.io/workflows", part: { name: "Workflow history", role: "Record completed steps and keep enough state to resume or compensate safely.", connection: "control-plane" } };

const implementations: Record<string, Implementation> = {
  "api-gateway": gateway, "reverse-proxy": gateway, "load-balancer": gateway, "websocket-gateway": gateway, "ingress-controller": gateway,
  "backend-service": routes, microservice: routes, "container-service": routes, "edge-function": routes, "serverless-function": routes,
  "background-worker": worker, "batch-scheduler": worker, "webhook-dispatcher": worker,
  "relational-database": relational, "database-replica": relational,
  "object-storage": object, "artifact-registry": object,
  "event-stream": events, "event-router": events, "pub-sub-topic": events, "event-broker": events,
  queue, "dead-letter-queue": queue, "retry-queue": queue,
  cache, "key-value-store": cache,
  "frontend-app": frontend,
  browser: { technology: "Web Fetch API", source: "https://fetch.spec.whatwg.org/", part: { name: "Request and response handler", role: "Send the request and pass a response, timeout, or network error back to the page.", connection: "control-plane" } },
  "mobile-app": { technology: "React Native", source: "https://reactnative.dev/docs/getting-started", part: frontend.part },
  "local-data-store": { technology: "IndexedDB", source: "https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API", part: { name: "Local records and pending edits", role: "Keep records on the device and retain writes until synchronization can confirm them.", connection: "control-plane" } },
  "workflow-engine": temporal,
  "retrieval-service": search, "search-index": search,
  "vector-database": { technology: "pgvector", source: "https://github.com/pgvector/pgvector", part: { name: "Vector similarity index", role: "Find nearby embeddings while honoring the query’s filters.", connection: "vector-retrieval" } },
  "identity-provider": { technology: "Keycloak", source: "https://www.keycloak.org/documentation", part: { name: "Identity and token endpoints", role: "Authenticate the user and issue tokens for the appropriate audience.", connection: "control-plane" } },
  "policy-engine": { technology: "Open Policy Agent", source: "https://www.openpolicyagent.org/docs", part: { name: "Policy evaluation", role: "Compare the actor and operation with rules before allowing the request.", connection: "control-plane" } },
  "document-database": { technology: "MongoDB", source: "https://www.mongodb.com/docs/manual/core/data-modeling-introduction/", part: { name: "Document collections", role: "Store related fields together and index the fields used in reads.", connection: "database-read-write" } },
  "time-series-database": { technology: "TimescaleDB", source: "https://docs.tigerdata.com/use-timescale/latest/", part: { name: "Time partitions", role: "Group timestamped data for efficient reads over a time range.", connection: "database-read-write" } },
  "data-warehouse": { technology: "ClickHouse", source: "https://clickhouse.com/docs/intro", part: { name: "Columnar tables", role: "Store analytical records and scan only the columns needed for an aggregate.", connection: "database-read-write" } },
  "cdc-capture": { technology: "Debezium", source: "https://debezium.io/documentation/reference/architecture.html", part: { name: "Log reader and checkpoint", role: "Read committed changes in order and resume at the last published position.", connection: "event-stream" } },
  "ci-cd-pipeline": { technology: "GitHub Actions", source: "https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions", part: { name: "Workflow and jobs", role: "Translate a trigger into isolated jobs and report their results.", connection: "control-plane" } },
  repository: { technology: "Git", source: "https://git-scm.com/book/en/v2/Git-Internals-Git-Objects", part: { name: "Objects and refs", role: "Store objects by identity and resolve branch references to the current commits.", connection: "control-plane" } },
  cdn: { technology: "Amazon CloudFront", source: "https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/ConfiguringCaching.html", part: { name: "Edge cache and origin rules", role: "Choose the cache key and fetch from the origin when a fresh copy is unavailable.", connection: "control-plane" } },
  "prompt-gateway": { technology: "LiteLLM Proxy", source: "https://docs.litellm.ai/docs/simple_proxy", part: { name: "Model routing and budget policy", role: "Validate model access and choose an eligible provider within the request budget.", connection: "control-plane" } },
  "hosted-llm": { technology: "OpenAI API", source: "https://platform.openai.com/docs/api-reference/responses", part: { name: "Inference endpoint", role: "Accept the model input and return generated content or a provider error.", connection: "model-inference" } },
  "ai-agent": { technology: "LangGraph", source: "https://docs.langchain.com/oss/python/langgraph/overview", part: { name: "State and tool coordinator", role: "Carry state between steps and dispatch permitted tool calls.", connection: "control-plane" } },
  "virtual-machine": { technology: "QEMU", source: "https://www.qemu.org/docs/master/system/introduction.html" },
  "cli-client": { technology: "Git CLI", source: "https://git-scm.com/docs" },
  "audit-log": observer, "trace-collector": observer, "metrics-collector": observer, "log-aggregator": observer, observability: observer,
  "kubernetes-cluster": { technology: "Kubernetes", source: "https://kubernetes.io/docs/concepts/architecture/", part: { name: "Control plane and worker nodes", role: "Schedule workloads onto available machines and reconcile them with the desired state.", connection: "control-plane" } },
  "service-mesh": { technology: "Istio", source: "https://istio.io/latest/docs/ops/deployment/architecture/", part: { name: "Service traffic proxies", role: "Apply the routing and traffic policies when services talk to one another.", connection: "control-plane" } },
  "schema-registry": { technology: "Apicurio Registry", source: "https://www.apicur.io/registry/docs/apicurio-registry/3.0.x/", part: { name: "Schema versions and compatibility", role: "Track the message format and check updates against the configured compatibility rules.", connection: "control-plane" } },
  "inference-server": { technology: "NVIDIA Triton", source: "https://docs.nvidia.com/deeplearning/triton-inference-server/user-guide/docs/", part: { name: "Model scheduler and runtime", role: "Group compatible requests where possible and run them on the loaded model.", connection: "model-inference" } },
  "graph-database": { technology: "Neo4j", source: "https://neo4j.com/docs/getting-started/appendix/graphdb-concepts/", part: { name: "Node and relationship store", role: "Index and traverse connected records to answer relationship queries.", connection: "database-read-write" } },
  "feature-flag-service": { technology: "Unleash", source: "https://docs.getunleash.io/concepts/activation-strategies", part: { name: "Rules and rollout cohorts", role: "Decide if the current user should receive the feature using its rollout rules.", connection: "control-plane" } },
  "key-management-service": { technology: "AWS KMS", source: "https://docs.aws.amazon.com/kms/latest/developerguide/overview.html", part: { name: "Managed key and access policy", role: "Check permission to use the key and perform the requested operation.", connection: "control-plane" } },
  "web-application-firewall": { technology: "AWS WAF", source: "https://docs.aws.amazon.com/waf/latest/developerguide/waf-chapter.html", part: { name: "Request rule evaluation", role: "Inspect incoming requests and apply the matching allow, rate, or block rule.", connection: "control-plane" } },
};

type PublishedComponent = { technology: string; source: string; claim: string; parts?: ImplementationPart[]; partOnly?: boolean };

export const publishedComponents: Readonly<Record<string, Readonly<Record<string, PublishedComponent>>>> = {
  uber: {
    rider: { technology: "Riblets", source: "https://www.uber.com/gb/en/blog/new-rider-app-architecture/", claim: "Uber Engineering describes Riblets in the rider app redesign, sharing an architecture across iOS and Android.", parts: [{ name: "Routing and business logic", role: "Separate on-screen state from the logic that routes the rider between features.", connection: "control-plane" }] },
    driver: { technology: "RIBs", source: "https://www.uber.com/qa/en/blog/driver-app-ribs-architecture/", claim: "Uber Engineering describes RIBs and plugins in its Carbon driver app redesign.", parts: [{ name: "Driver session and feature plugins", role: "Attach driver experiences to the active session and keep feature logic isolated.", connection: "control-plane" }] },
    geo: { technology: "H3", source: "https://www.uber.com/us/en/blog/h3/", claim: "Uber describes H3 as its hierarchical grid for representing and analyzing geographic locations.", partOnly: true, parts: [{ name: "H3 cell index", role: "Turn latitude and longitude into hierarchical cells for geographic grouping.", connection: "cache" }] },
    trip: { technology: "Uber Fulfillment Platform", source: "https://www.uber.com/us/en/blog/fulfillment-platform-rearchitecture/", claim: "Uber describes a shared fulfillment platform for the lifecycle of rides and deliveries." },
  },
  dropbox: {
    sync: { technology: "Nucleus", source: "https://dropbox.tech/infrastructure/rewriting-the-heart-of-our-sync-engine", claim: "Dropbox documents Nucleus as its rewritten client file-sync engine.", parts: [{ name: "File and folder reconciliation", role: "Reconcile local changes with the shared folder state when devices come back online.", connection: "control-plane" }] },
    blocks: { technology: "Magic Pocket", source: "https://dropbox.tech/infrastructure/inside-the-magic-pocket", claim: "Dropbox documents Magic Pocket as its block storage service.", parts: [
      { name: "Block index", technology: "Sharded MySQL", semanticType: "relational-database", role: "Resolve a block’s identifier to the cell and bucket that store it.", connection: "database-read-write" },
      { name: "Storage devices", role: "Read the requested bytes from a storage device using the resolved location.", connection: "object-transfer" },
    ] },
  },
  airbnb: {
    search: { technology: "Embedding-based retrieval", source: "https://airbnb.tech/ai-ml/embedding-based-retrieval-for-airbnb-search/", claim: "Airbnb Engineering describes using embeddings to retrieve listing candidates for search." },
  },
  slack: Object.fromEntries(["gateway", "admin", "channel", "presence"].map((id) => [id, { technology: "Slack real-time messaging", source: "https://slack.engineering/real-time-messaging/", claim: "Slack Engineering documents this server role in its real-time messaging architecture." }])),
  notion: {
    local: { technology: "SQLite", source: "https://www.notion.com/blog/how-we-made-notion-available-offline", claim: "Notion documents SQLite as the local on-device persistence layer used for offline mode.", parts: [{ name: "Offline pages and record store", role: "Track which pages are available offline and store the records needed to display them.", connection: "control-plane" }] },
    blocks: { technology: "Notion block model", source: "https://www.notion.com/blog/data-model-behind-notion", claim: "Notion documents blocks as the unit of content and describes how they are related." },
  },
  figma: {
    session: { technology: "Figma multiplayer server", source: "https://www.figma.com/blog/how-figmas-multiplayer-technology-works/", claim: "Figma describes a server that receives and orders shared document edits.", parts: [{ name: "Per-document session process", role: "Receive property changes, decide their order, and broadcast updates to editors of the same document.", connection: "websocket" }] },
  },
  github: {
    runner: { technology: "GitHub-hosted runners", source: "https://docs.github.com/en/actions/concepts/runners/github-hosted-runners", claim: "GitHub documents that its hosted runners execute workflow jobs in managed environments." },
    merge: { technology: "GitHub merge queue", source: "https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue", claim: "GitHub documents checks on queued changes against the latest target branch." },
  },
  "uber-eats": {
    order: { technology: "Uber Fulfillment Platform", source: "https://www.uber.com/us/en/blog/fulfillment-platform-rearchitecture/", claim: "Uber describes a shared platform for fulfillment across rides and delivery orders." },
    search: { technology: "Uber Eats search pipeline", source: "https://www.uber.com/in/en/blog/uber-eats-search-pipeline/", claim: "Uber Engineering describes how its Eats search pipeline retrieves and scores candidates.", parts: [{ name: "Candidate retrieval and ranking", role: "Find candidate items and order the matches before the results are presented.", connection: "control-plane" }] },
  },
  "google-drive": {
    changes: { technology: "Drive Changes API", source: "https://developers.google.com/workspace/drive/api/guides/manage-changes", claim: "Google documents an API for listing changes to a user’s files or a shared drive.", parts: [{ name: "Change page token", role: "Return the next page of changes and a token the client can keep for its next sync.", connection: "control-plane" }] },
  },
  linear: {
    sync: { technology: "Linear Sync Engine", source: "https://linear.app/now/rebuilding-delta-sync-read-path", claim: "Linear Engineering describes retrieving incremental changes for a workspace.", parts: [{ name: "Delta read path", role: "Return updates after the client’s last known position so it can catch up.", connection: "control-plane" }] },
  },
  stripe: {
    intent: { technology: "Stripe Payment Intents API", source: "https://docs.stripe.com/payments/payment-intents", claim: "Stripe documents the PaymentIntent object and the state it tracks across payment attempts.", parts: [{ name: "Payment status and required action", role: "Report whether the payment succeeded, needs customer action, or can be tried again.", connection: "control-plane" }] },
  },
  cloudflare: {
    worker: { technology: "Cloudflare Workers", source: "https://developers.cloudflare.com/workers/reference/how-workers-works/", claim: "Cloudflare documents Workers as code running in isolates in its runtime.", parts: [{ name: "Worker isolate", role: "Run the configured request handler in an isolated environment and produce a response.", connection: "control-plane" }] },
  },
  datadog: {
    agent: { technology: "Datadog Agent", source: "https://docs.datadoghq.com/agent/architecture/", claim: "Datadog documents the Collector and Forwarder in the Agent’s architecture.", parts: [
      { name: "Collector", role: "Run checks and gather metrics from the services being watched.", connection: "control-plane" },
      { name: "Forwarder", role: "Send collected measurements to Datadog over HTTPS and buffer them temporarily during interruptions.", connection: "http-rest" },
    ] },
  },
};

export function implementationFor(node: ArchitectureNode) {
  const implementation = implementations[node.semanticType];
  if (implementation !== routes) return implementation;
  const name = node.name.toLowerCase();
  if (/book|reserv|availability|calendar/.test(name)) return { ...routes, part: { name: "Reservation rules", role: "Check capacity and conflicting reservations before accepting the change.", connection: "control-plane" as const } };
  if (/payment|charge|settle|billing|checkout/.test(name)) return { ...routes, part: { name: "Payment rules and deduplication", role: "Look up the action key and enforce a single charge or settlement per request.", connection: "control-plane" as const } };
  if (/dispatch|match/.test(name)) return { ...routes, part: { name: "Candidate selection", role: "Filter available candidates and rank them before making the assignment.", connection: "control-plane" as const } };
  if (/revision|history|version/.test(name)) return { ...routes, part: { name: "Revision resolver", role: "Find the requested revision and check whether it can still be opened or restored.", connection: "control-plane" as const } };
  if (/transfer/.test(name)) return { ...routes, part: { name: "Transfer coordinator", role: "Match the request to the referenced file or block and report whether its transfer completed.", connection: "control-plane" as const } };
  return routes;
}
