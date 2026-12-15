import type { Category } from "./schema";

export type CatalogItem = {
  semanticType: string;
  name: string;
  category: Category;
  shortCode: string;
  description: string;
  defaultProtocols: string[];
};

export const categoryMeta: Record<Category, { label: string; color: string; soft: string }> = {
  client: { label: "Client", color: "#0891b2", soft: "#cffafe" },
  networking: { label: "Networking", color: "#2563eb", soft: "#dbeafe" },
  compute: { label: "Compute", color: "#7c3aed", soft: "#ede9fe" },
  data: { label: "Data", color: "#0f9f75", soft: "#d1fae5" },
  messaging: { label: "Messaging", color: "#b77900", soft: "#fef3c7" },
  ai: { label: "AI / ML", color: "#c026d3", soft: "#fae8ff" },
  security: { label: "Security", color: "#e0442e", soft: "#fee2e2" },
  devops: { label: "DevOps", color: "#596273", soft: "#e5e7eb" },
};

export const nodeCatalog: CatalogItem[] = [
  {"semanticType": "redirect-resolver", "name": "Redirect resolver", "category": "compute", "shortCode": "RR", "description": "Resolve a short code and reject expired or disabled links.", "defaultProtocols": []},
  {"semanticType": "alias-registry", "name": "Alias registry", "category": "data", "shortCode": "AR", "description": "Reserve a unique alias atomically and store its owner and expiry.", "defaultProtocols": []},
  {"semanticType": "geo-index", "name": "Geospatial index", "category": "data", "shortCode": "GI", "description": "Find available people or places within a search radius.", "defaultProtocols": []},
  {"semanticType": "dispatch-engine", "name": "Dispatch engine", "category": "compute", "shortCode": "DE", "description": "Reserve an available courier with a time-limited offer.", "defaultProtocols": []},
  {"semanticType": "payment-orchestrator", "name": "Payment orchestrator", "category": "compute", "shortCode": "PO", "description": "Coordinate authorizations, capture and refunds using idempotency keys.", "defaultProtocols": []},
  {"semanticType": "transactional-outbox", "name": "Transactional outbox", "category": "messaging", "shortCode": "TO", "description": "Publish committed state changes without losing events after a crash.", "defaultProtocols": []},
  {"semanticType": "video-transcoder", "name": "Video transcoder", "category": "compute", "shortCode": "VT", "description": "Encode adaptive bitrate renditions and package media segments.", "defaultProtocols": []},
  {"semanticType": "ad-insertion", "name": "Ad insertion", "category": "compute", "shortCode": "AI", "description": "Combine licensed content with eligible ad breaks.", "defaultProtocols": []},
  {"semanticType": "device-pairing", "name": "Device pairing", "category": "security", "shortCode": "DP", "description": "Bind a single-use QR challenge to a device session.", "defaultProtocols": []},
  {"semanticType": "auction-engine", "name": "Auction engine", "category": "compute", "shortCode": "AE", "description": "Rank eligible bids before an absolute auction deadline.", "defaultProtocols": []},
  {"semanticType": "demand-adapter", "name": "Demand adapter", "category": "compute", "shortCode": "DA", "description": "Translate partner requests and limit parallel bids.", "defaultProtocols": []},
  {"semanticType": "fraud-filter", "name": "Invalid traffic filter", "category": "security", "shortCode": "FF", "description": "Screen requests and events for invalid traffic.", "defaultProtocols": []},
  {"semanticType": "reconciliation-ledger", "name": "Reconciliation ledger", "category": "data", "shortCode": "RL", "description": "Match billable events to payouts and record adjustments.", "defaultProtocols": []},
  {"semanticType": "code-indexer", "name": "Code indexer", "category": "compute", "shortCode": "CI", "description": "Parse changed source files and resolve language-specific symbols.", "defaultProtocols": []},
  {"semanticType": "architecture-ir", "name": "Architecture registry", "category": "data", "shortCode": "AI", "description": "Store versioned service contracts, dependencies and source evidence.", "defaultProtocols": []},
  {"semanticType": "isolated-runner", "name": "Isolated runner", "category": "compute", "shortCode": "IR", "description": "Run untrusted builds in short-lived workspaces with restricted access.", "defaultProtocols": []},
  {"semanticType": "approval-gate", "name": "Approval gate", "category": "security", "shortCode": "AG", "description": "Require reviewer approval for a specific artifact digest.", "defaultProtocols": []},
  {"semanticType": "rate-limiter", "name": "Rate limiter", "category": "networking", "shortCode": "RL", "description": "Apply request budgets per identity and endpoint.", "defaultProtocols": []},
  {"semanticType": "stream-processor", "name": "Stream processor", "category": "compute", "shortCode": "SP", "description": "Deduplicate events and aggregate them over time windows.", "defaultProtocols": []},

  { semanticType: "user", name: "User", category: "client", shortCode: "US", description: "A person or actor using the system.", defaultProtocols: [] },
  { semanticType: "browser", name: "Web Browser", category: "client", shortCode: "WB", description: "Browser-based client application.", defaultProtocols: ["HTTPS"] },
  { semanticType: "mobile-app", name: "Mobile App", category: "client", shortCode: "MA", description: "Native or cross-platform mobile client.", defaultProtocols: ["HTTPS", "WebSocket"] },
  { semanticType: "external-client", name: "External Client", category: "client", shortCode: "EC", description: "Partner or third-party system client.", defaultProtocols: ["HTTPS"] },
  { semanticType: "dns", name: "DNS", category: "networking", shortCode: "DN", description: "Domain name resolution boundary.", defaultProtocols: ["DNS"] },
  { semanticType: "cdn", name: "CDN", category: "networking", shortCode: "CD", description: "Globally distributed content delivery.", defaultProtocols: ["HTTPS"] },
  { semanticType: "load-balancer", name: "Load Balancer", category: "networking", shortCode: "LB", description: "Distributes traffic across targets.", defaultProtocols: ["HTTPS", "TCP"] },
  { semanticType: "api-gateway", name: "API Gateway", category: "networking", shortCode: "AG", description: "Managed API entry point and policy boundary.", defaultProtocols: ["HTTPS", "REST"] },
  { semanticType: "frontend-app", name: "Frontend App", category: "compute", shortCode: "FE", description: "Web application presentation tier.", defaultProtocols: ["HTTPS"] },
  { semanticType: "backend-service", name: "Backend Service", category: "compute", shortCode: "BE", description: "Core server-side application service.", defaultProtocols: ["REST", "gRPC"] },
  { semanticType: "microservice", name: "Microservice", category: "compute", shortCode: "MS", description: "Independently deployable bounded service.", defaultProtocols: ["REST", "gRPC"] },
  { semanticType: "serverless-function", name: "Serverless Function", category: "compute", shortCode: "FN", description: "Event-driven stateless compute.", defaultProtocols: ["HTTPS", "Events"] },
  { semanticType: "kubernetes-cluster", name: "Kubernetes Cluster", category: "compute", shortCode: "K8", description: "Container orchestration boundary.", defaultProtocols: ["HTTPS", "gRPC"] },
  { semanticType: "relational-database", name: "Relational Database", category: "data", shortCode: "SQL", description: "Transactional relational datastore.", defaultProtocols: ["SQL"] },
  { semanticType: "document-database", name: "Document Database", category: "data", shortCode: "DOC", description: "Document-oriented datastore.", defaultProtocols: ["Wire protocol"] },
  { semanticType: "cache", name: "Cache", category: "data", shortCode: "CA", description: "Low-latency transient data store.", defaultProtocols: ["RESP"] },
  { semanticType: "vector-database", name: "Vector Database", category: "data", shortCode: "VEC", description: "Embedding index and similarity search.", defaultProtocols: ["HTTPS", "gRPC"] },
  { semanticType: "object-storage", name: "Object Storage", category: "data", shortCode: "OBJ", description: "Durable blob and file storage.", defaultProtocols: ["HTTPS"] },
  { semanticType: "queue", name: "Message Queue", category: "messaging", shortCode: "MQ", description: "Buffered asynchronous work handoff.", defaultProtocols: ["AMQP"] },
  { semanticType: "event-broker", name: "Event Broker", category: "messaging", shortCode: "EB", description: "Routes and distributes domain events.", defaultProtocols: ["AMQP", "MQTT"] },
  { semanticType: "pub-sub-topic", name: "Pub/Sub Topic", category: "messaging", shortCode: "PS", description: "Fan-out event publication channel.", defaultProtocols: ["Pub/Sub"] },
  { semanticType: "event-stream", name: "Event Stream", category: "messaging", shortCode: "ES", description: "Ordered durable event log.", defaultProtocols: ["Kafka"] },
  { semanticType: "hosted-llm", name: "Hosted LLM", category: "ai", shortCode: "LLM", description: "Managed language model inference endpoint.", defaultProtocols: ["HTTPS"] },
  { semanticType: "embedding-model", name: "Embedding Model", category: "ai", shortCode: "EM", description: "Converts content to vector representations.", defaultProtocols: ["HTTPS"] },
  { semanticType: "ai-agent", name: "AI Agent", category: "ai", shortCode: "AI", description: "Reasoning workflow using models and tools.", defaultProtocols: ["HTTPS"] },
  { semanticType: "retrieval-service", name: "Retrieval Service", category: "ai", shortCode: "RT", description: "Retrieves and ranks relevant context.", defaultProtocols: ["HTTPS", "gRPC"] },
  { semanticType: "identity-provider", name: "Identity Provider", category: "security", shortCode: "ID", description: "Authentication and identity authority.", defaultProtocols: ["OIDC", "OAuth 2.0"] },
  { semanticType: "secrets-manager", name: "Secrets Manager", category: "security", shortCode: "SM", description: "Protected secrets and key storage.", defaultProtocols: ["HTTPS"] },
  { semanticType: "repository", name: "Source Repository", category: "devops", shortCode: "RE", description: "Version-controlled source and configuration.", defaultProtocols: ["Git"] },
  { semanticType: "observability", name: "Observability", category: "devops", shortCode: "OB", description: "Logs, metrics, traces and alerting.", defaultProtocols: ["OTLP", "HTTPS"] },

  // Client
  { semanticType: "desktop-app", name: "Desktop App", category: "client", shortCode: "DA", description: "Installed client application for desktop users.", defaultProtocols: ["HTTPS", "WebSocket"] },
  { semanticType: "cli-client", name: "CLI Client", category: "client", shortCode: "CLI", description: "Command-line client for scripts and operators.", defaultProtocols: ["HTTPS", "SSH"] },
  { semanticType: "iot-device", name: "IoT Device", category: "client", shortCode: "IOT", description: "Device that sends telemetry or receives control commands.", defaultProtocols: ["MQTT", "CoAP"] },
  { semanticType: "webhook-sender", name: "Webhook Sender", category: "client", shortCode: "WHS", description: "External system that delivers changes via HTTP callbacks.", defaultProtocols: ["HTTPS"] },
  { semanticType: "kiosk", name: "Kiosk", category: "client", shortCode: "KS", description: "Dedicated terminal for shared or public interactions.", defaultProtocols: ["HTTPS"] },
  { semanticType: "browser-extension", name: "Browser Extension", category: "client", shortCode: "BX", description: "Browser add-on that reads or extends page interactions.", defaultProtocols: ["HTTPS", "WebExtensions"] },

  { semanticType: "local-data-store", name: "Local Data Store", category: "client", shortCode: "LDS", description: "Stores an app’s data on the same device for fast and offline access.", defaultProtocols: ["Local storage"] },

  // Networking
  { semanticType: "reverse-proxy", name: "Reverse Proxy", category: "networking", shortCode: "RP", description: "Forwards inbound requests to upstream services.", defaultProtocols: ["HTTPS", "TCP"] },
  { semanticType: "ingress-controller", name: "Ingress Controller", category: "networking", shortCode: "ING", description: "Applies host and path routing at a cluster boundary.", defaultProtocols: ["HTTPS", "HTTP"] },
  { semanticType: "service-mesh", name: "Service Mesh", category: "networking", shortCode: "MESH", description: "Manages identity, routing and retries between services.", defaultProtocols: ["mTLS", "gRPC"] },
  { semanticType: "private-network", name: "Private Network", category: "networking", shortCode: "VPC", description: "Isolates endpoints in a private address space.", defaultProtocols: ["IP"] },
  { semanticType: "nat-gateway", name: "NAT Gateway", category: "networking", shortCode: "NAT", description: "Provides outbound internet access for private endpoints.", defaultProtocols: ["IP", "TCP"] },
  { semanticType: "websocket-gateway", name: "WebSocket Gateway", category: "networking", shortCode: "WSG", description: "Accepts persistent connections and routes realtime messages.", defaultProtocols: ["WebSocket"] },

  // Compute
  { semanticType: "background-worker", name: "Background Worker", category: "compute", shortCode: "BW", description: "Processes tasks asynchronously outside the request path.", defaultProtocols: ["AMQP", "Events"] },
  { semanticType: "workflow-engine", name: "Workflow Engine", category: "compute", shortCode: "WF", description: "Coordinates durable steps, retries and compensation.", defaultProtocols: ["HTTPS", "gRPC"] },
  { semanticType: "batch-scheduler", name: "Batch Scheduler", category: "compute", shortCode: "SCHED", description: "Starts batch tasks on a schedule or trigger.", defaultProtocols: ["Cron", "Events"] },
  { semanticType: "virtual-machine", name: "Virtual Machine", category: "compute", shortCode: "VM", description: "Runs workloads on a dedicated virtual operating system.", defaultProtocols: ["SSH", "TCP"] },
  { semanticType: "edge-function", name: "Edge Function", category: "compute", shortCode: "EDGE", description: "Runs request logic close to users at the network edge.", defaultProtocols: ["HTTPS"] },
  { semanticType: "container-service", name: "Container Service", category: "compute", shortCode: "CTR", description: "Deploys and scales a containerized service.", defaultProtocols: ["HTTPS", "gRPC"] },

  // Data
  { semanticType: "key-value-store", name: "Key-Value Store", category: "data", shortCode: "KV", description: "Stores values by key for low-latency reads and writes.", defaultProtocols: ["HTTPS", "RESP"] },
  { semanticType: "time-series-database", name: "Time-Series Database", category: "data", shortCode: "TS", description: "Stores and queries timestamped measurements.", defaultProtocols: ["SQL", "HTTPS"] },
  { semanticType: "graph-database", name: "Graph Database", category: "data", shortCode: "GDB", description: "Stores entities and traversable relationships.", defaultProtocols: ["Cypher", "Gremlin"] },
  { semanticType: "search-index", name: "Search Index", category: "data", shortCode: "IDX", description: "Indexes content for full-text search and filtering.", defaultProtocols: ["HTTPS"] },
  { semanticType: "data-warehouse", name: "Data Warehouse", category: "data", shortCode: "DWH", description: "Stores structured datasets for analytical queries.", defaultProtocols: ["SQL"] },
  { semanticType: "database-replica", name: "Database Replica", category: "data", shortCode: "DBR", description: "Replicates source data for read scaling or failover.", defaultProtocols: ["SQL", "Replication"] },

  // Messaging
  { semanticType: "dead-letter-queue", name: "Dead-Letter Queue", category: "messaging", shortCode: "DLQ", description: "Holds failed messages for inspection and replay.", defaultProtocols: ["AMQP", "Events"] },
  { semanticType: "retry-queue", name: "Retry Queue", category: "messaging", shortCode: "RQ", description: "Buffers failed work until its next scheduled attempt.", defaultProtocols: ["AMQP", "Events"] },
  { semanticType: "webhook-dispatcher", name: "Webhook Dispatcher", category: "messaging", shortCode: "WHD", description: "Delivers callbacks with signing and retry policies.", defaultProtocols: ["HTTPS"] },
  { semanticType: "cdc-capture", name: "Change Data Capture", category: "messaging", shortCode: "CDC", description: "Publishes changes from a database log as events.", defaultProtocols: ["Kafka", "Replication"] },
  { semanticType: "event-router", name: "Event Router", category: "messaging", shortCode: "EVR", description: "Filters, transforms and sends events to matching targets.", defaultProtocols: ["Events", "HTTPS"] },
  { semanticType: "schema-registry", name: "Schema Registry", category: "messaging", shortCode: "SR", description: "Versions and validates event schemas for producers and consumers.", defaultProtocols: ["HTTPS", "Avro"] },

  // Ai
  { semanticType: "inference-server", name: "Inference Server", category: "ai", shortCode: "INF", description: "Hosts models and serves inference on owned infrastructure.", defaultProtocols: ["HTTPS", "gRPC"] },
  { semanticType: "prompt-gateway", name: "Prompt Gateway", category: "ai", shortCode: "PG", description: "Routes model requests and applies budgets and request policies.", defaultProtocols: ["HTTPS"] },
  { semanticType: "model-registry", name: "Model Registry", category: "ai", shortCode: "MR", description: "Tracks model artifacts, versions and deployment approvals.", defaultProtocols: ["HTTPS"] },
  { semanticType: "feature-store", name: "Feature Store", category: "ai", shortCode: "FS", description: "Serves versioned features for training and online prediction.", defaultProtocols: ["HTTPS", "gRPC"] },
  { semanticType: "reranker", name: "Reranker", category: "ai", shortCode: "RANK", description: "Reorders retrieved items by relevance to a query.", defaultProtocols: ["HTTPS", "gRPC"] },
  { semanticType: "content-safety-filter", name: "Content Safety Filter", category: "ai", shortCode: "CSF", description: "Classifies or filters inputs and outputs against content policies.", defaultProtocols: ["HTTPS"] },

  // Security
  { semanticType: "web-application-firewall", name: "Web Application Firewall", category: "security", shortCode: "WAF", description: "Inspects HTTP traffic and blocks disallowed requests.", defaultProtocols: ["HTTPS"] },
  { semanticType: "policy-engine", name: "Policy Engine", category: "security", shortCode: "PE", description: "Evaluates authorization rules for applications and services.", defaultProtocols: ["HTTPS", "gRPC"] },
  { semanticType: "key-management-service", name: "Key Management Service", category: "security", shortCode: "KMS", description: "Creates, rotates and authorizes use of encryption keys.", defaultProtocols: ["HTTPS"] },
  { semanticType: "certificate-authority", name: "Certificate Authority", category: "security", shortCode: "CAU", description: "Issues and revokes trusted certificates.", defaultProtocols: ["ACME", "X.509"] },
  { semanticType: "audit-log", name: "Audit Log", category: "security", shortCode: "AUD", description: "Records security-relevant actions for traceability and review.", defaultProtocols: ["Syslog", "HTTPS"] },
  { semanticType: "data-loss-prevention", name: "Data Loss Prevention", category: "security", shortCode: "DLP", description: "Detects sensitive information and applies handling policies.", defaultProtocols: ["HTTPS"] },

  // Devops
  { semanticType: "ci-cd-pipeline", name: "CI/CD Pipeline", category: "devops", shortCode: "CI", description: "Builds, tests and deploys changes through configured stages.", defaultProtocols: ["Git", "HTTPS"] },
  { semanticType: "artifact-registry", name: "Artifact Registry", category: "devops", shortCode: "AR", description: "Stores versioned build outputs and container images.", defaultProtocols: ["HTTPS", "OCI"] },
  { semanticType: "metrics-collector", name: "Metrics Collector", category: "devops", shortCode: "MET", description: "Collects and forwards numeric telemetry.", defaultProtocols: ["OTLP", "Prometheus"] },
  { semanticType: "log-aggregator", name: "Log Aggregator", category: "devops", shortCode: "LOG", description: "Collects, transforms and routes service logs.", defaultProtocols: ["Syslog", "OTLP"] },
  { semanticType: "trace-collector", name: "Trace Collector", category: "devops", shortCode: "TRC", description: "Receives spans and forwards distributed traces.", defaultProtocols: ["OTLP", "gRPC"] },
  { semanticType: "feature-flag-service", name: "Feature Flag Service", category: "devops", shortCode: "FF", description: "Evaluates rollout rules and serves feature toggles.", defaultProtocols: ["HTTPS", "SSE"] },
];

export const catalogByType = new Map(nodeCatalog.map((item) => [item.semanticType, item]));
