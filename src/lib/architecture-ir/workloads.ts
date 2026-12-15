import { createConnector, createNode } from "@/lib/domain/factory";
import type { Connector, GenerationRequest } from "@/lib/domain/schema";

type Workload = {
  name: string;
  match: RegExp;
  summary: string;
  tradeoffs: [title: string, rationale: string][];
  // Each row describes a system boundary and its internal operation.
  roles: Record<string, [type: string, name: string, operation: string, outcome: string]>;
  paths: [from: string, to: string, payload: string, type?: Connector["type"]][];
};

const workloads: Workload[] = [
  {
    name: "URL shortener",
    summary: "Owners reserve a short code. Visitors get a redirect from a nearby cache or the authoritative link record. Click reporting runs separately so analytics delays do not block navigation.",
    tradeoffs: [
      ["Protect the redirect path", "Budget 25 ms for network and edge checks, 10 ms for resolution, 35 ms for a local database miss and 20 ms for the response. This 90 ms target excludes the destination. Test cold caches and popular aliases separately."],
      ["Scale reads before partitioning", "100,000 redirects per day average 1.16 per second. One million average 11.6. Start with two stateless instances across zones and a replicated SQL store. Measure peak-to-average traffic, coalesce concurrent misses and add regional readers when latency rises."],
    ],
    match: /url[- ]shorten|short(?:en(?:ed)?)? (?:url|link)|bitly/i,
    roles: {
      web: ["browser", "Link dashboard", "Link editor", "Collect a destination, optional custom alias and expiration date."],
      visitor: ["browser", "Visitor", "Redirect handler", "Follow the temporary redirect to the original website."],
      edge: ["rate-limiter", "Edge protection", "Abuse checks", "Throttle enumeration and reject suspicious traffic before lookup."],
      api: ["backend-service", "Link management", "Owner authorization", "Validate the URL scheme and check ownership before changing a link."],
      registry: ["alias-registry", "Link database", "Unique alias index", "Reserve a random code or reject a duplicate custom alias in one transaction."],
      redirect: ["redirect-resolver", "Redirect service", "Expiry check", "Return a 302 for an active link or 410 for an expired or disabled link."],
      cache: ["cache", "Hot links", "Bounded TTL", "Cache the destination only until expiry and invalidate on deletion."],
      clicks: ["event-stream", "Click stream", "Event partition", "Buffer click IDs without holding up the redirect."],
      stats: ["stream-processor", "Click analytics", "Privacy filter", "Aggregate counts by country and device without retaining raw IP addresses."],
      reports: ["data-warehouse", "Usage reports", "Daily rollups", "Serve per-link totals to the owner without scanning raw events."],
      monitor: ["observability", "Regional health", "Latency alarms", "Monitor redirect latency, cache misses and unhealthy replicas."],
    },
    paths: [
      ["visitor","edge","Short code"],["edge","redirect","Allowed lookup"],["redirect","cache","Active link lookup","cache"],
      ["redirect","registry","Cache miss","database-read-write"],["redirect","visitor","302 or 410"],
      ["web","api","Create or deactivate"],["api","registry","Commit alias","database-read-write"],["api","cache","Invalidate code","cache"],
      ["redirect","clicks","Click ID","event-stream"],["clicks","stats","Click batch","event-stream"],["stats","reports","Grouped totals","database-read-write"],
      ["api","reports","Owner statistics","database-read-write"],["redirect","monitor","Request timing","event-stream"],
    ],
  },
  {
    name: "Local food delivery",
    summary: "The restaurant confirms the order before dispatch. A durable order record coordinates payment, inventory and refunds. GPS updates travel independently so a tracking outage cannot lose an order.",
    tradeoffs: [
      ["Launch in one city", "Run the API, orders and dispatch as modules of one application with a standby SQL database and spatial indexes. Use a separate outbox worker. At 5,000 couriers sending every five seconds, plan for 1,000 fixes per second. Keep only the latest position on the hot path."],
      ["Expand by city", "At ten million users, partition orders by home city, isolate tracking gateways and scale dispatch workers on offer lag. Shed stale positions during meal peaks. If no courier accepts before the order deadline, notify the restaurant and reverse the authorization."],
      ["Illustrative monthly cost", "Assume two app replicas at $50 each, $200 for replicated SQL and $100 for workers and tracking per city. That is $400 per city per month before maps, payment fees, network and peak headroom. Recalculate from concurrent couriers and orders per minute."],
    ],
    match: /food delivery|swiggy|doordash|restaurant.{0,80}(courier|delivery partner)/i,
    roles: {
      customer: ["mobile-app","Customer app","Checkout","Browse nearby menus, submit a stable order ID and track delivery."],
      restaurant: ["browser","Restaurant console","Order acceptance","Confirm stock, update prices and accept or cancel an order."],
      courier: ["mobile-app","Courier app","Offline buffer","Send sequenced GPS fixes and retry unacknowledged delivery updates."],
      admin: ["browser","Operations console","Exception queue","Resolve stalled orders, disputed refunds and courier earnings."],
      api: ["backend-service","City API","Tenant and role checks","Route each actor to permitted operations in the correct city."],
      search: ["geo-index","Nearby search","Distance filter","Rank open restaurants and available couriers by travel distance."],
      orders: ["workflow-engine","Order lifecycle","State transitions","Reject duplicate orders and compensate cancelled reservations with a refund."],
      db: ["relational-database","Orders and menus","Versioned order record","Commit inventory, order status and pending events atomically."],
      pay: ["payment-orchestrator","Payments and payouts","Payment deduplication","Reconcile a timed-out payment before retrying or issuing a refund."],
      outbox: ["transactional-outbox","Order events","Outbox relay","Retry unsent committed events and preserve order within each order ID."],
      assign: ["dispatch-engine","Courier dispatch","Offer lease","Offer the trip to one courier at a time and widen the radius after timeout."],
      track: ["websocket-gateway","Live tracking","Connection recovery","Resume from the last acknowledged location after reconnecting."],
      notify: ["background-worker","Notifications","Delivery receipt","Send order changes once and retry transient push failures."],
    },
    paths: [
      ["customer","api","Menu or order"],["restaurant","api","Menu and stock"],["admin","api","Resolve exception"],["api","search","Nearby places","database-read-write"],
      ["api","orders","Order ID"],["orders","pay","Authorize or refund"],["orders","db","Order version","database-read-write"],["orders","outbox","Committed change","async-message"],
      ["outbox","assign","Accepted order","async-message"],["assign","search","Free couriers","database-read-write"],["assign","courier","Trip offer"],["courier","track","GPS fix","websocket"],
      ["track","assign","Latest position","websocket"],["track","customer","Courier position","websocket"],["outbox","notify","Status change","async-message"],["notify","customer","Push update"],["assign","orders","Trip outcome"],
    ],
  },
  {
    name: "Ad-supported video streaming",
    summary: "Editors publish encoded video to a replicated origin. Viewers receive regional playback rights and an ad schedule, then fetch segments from nearby caches. Device pairing, progress and analytics run separately.",
    tradeoffs: [
      ["Start with managed delivery", "Use managed encoding and a single CDN with regional origin failover. Prewarm popular openings and start with a small rendition. Budget 300 ms for rights, 250 ms for ads, 350 ms for the manifest and 1 s for the first segment and decode. Add multi-CDN steering when outage exposure or negotiated traffic rates justify it."],
      ["Size bandwidth and storage", "At an assumed 3 Mbps average, 500,000 concurrent viewers consume 1.5 Tbps. At 10,000 catalog hours and 20 Mbps across all renditions, allow 90 TB per copy or 180 TB across two regions, before masters and backups."],
      ["Illustrative monthly costs in USD", "Assume 10 hours per active viewer at 3 Mbps, or 13.5 GB each. At an assumed $0.02 per delivered GB plus $5,000 shared monthly origin, storage, compute and monitoring, 100k viewers cost $32,000, 1M cost $275,000, 10M cost $2.705M and 50M cost $13.505M. Excludes licensing, initial encoding, ad fees and volume discounts."],
    ],
    match: /video streaming|streaming platform|tubi|adaptive streaming/i,
    roles: {
      viewer: ["mobile-app","TV, web and mobile","Adaptive player","Choose a playable bitrate and retry segments on a healthy edge."],
      cms: ["frontend-app","Content management","Rights editor","Import licensed files, metadata, regions and ad break schedules."],
      encode: ["video-transcoder","Encoding workers","Rendition packager","Produce aligned 360p to 4K segments and adaptive manifests."],
      origin: ["object-storage","Media origin","Regional replicas","Retain versioned segments and recover from a second region."],
      cdn: ["cdn","Global CDN","Origin shield","Reuse popular segments across viewers and fail over to a replica."],
      playback: ["backend-service","Playback sessions","Entitlement check","Check region, anonymous session and consent before signing a short-lived manifest."],
      catalog: ["search-index","Catalog search","Availability index","Remove delisted titles and filter results by region."],
      pairing: ["device-pairing","QR pairing","Challenge exchange","Link a TV to a consented session with an expiring one-use code."],
      state: ["key-value-store","Resume positions","Progress merge","Keep the latest verified playhead across linked devices."],
      ads: ["ad-insertion","Ad breaks","Manifest stitching","Insert pre-roll, mid-roll and post-roll ads or continue playback after a timeout."],
      partner: ["external-client","Ad network","Creative selection","Return a compatible VAST creative within the allotted time."],
      events: ["event-stream","Viewing events","Consent filter","Collect permitted playback, buffering and impression events."],
      analytics: ["stream-processor","Audience analytics","Session windows","Measure startup time, ad completion and watch duration."],
      recommend: ["inference-server","Recommendations","Candidate ranking","Rank available titles or show regional favorites for new viewers."],
      monitor: ["observability","Playback health","Regional alarms","Track startup delay, rebuffering and origin failure."],
    },
    paths: [
      ["cms","encode","Media and rights","async-message"],["encode","origin","Packaged renditions","object-transfer"],["cms","catalog","Publish or delist","database-read-write"],
      ["viewer","playback","Browse or play"],["playback","catalog","Available titles","database-read-write"],["playback","recommend","Rank titles","model-inference"],
      ["viewer","pairing","Scan QR"],["pairing","state","Linked devices","database-read-write"],["playback","state","Last position","database-read-write"],
      ["playback","ads","Break schedule"],["ads","partner","Consent-aware VAST"],["ads","viewer","Signed manifest"],["viewer","cdn","Segment request"],["cdn","origin","Cache miss","object-transfer"],
      ["viewer","events","Playback signals","event-stream"],["events","analytics","Events","event-stream"],["analytics","monitor","Quality metrics","event-stream"],
    ],
  },
  {
    name: "Real-time advertising exchange",
    summary: "A regional auction filters each opportunity, asks eligible buyers for bids and returns one result before the deadline. Independent consumers reconcile revenue and update reports without delaying the publisher.",
    tradeoffs: [
      ["Reserve the auction deadline", "Allocate 10 ms for ingress and consent, 5 ms for local rules, 65 ms for parallel bids, 10 ms for ranking and 10 ms for serialization and slack. Pin rule versions, close once using an atomic state change and ignore late bids. Check p99 end to end."],
      ["Bound fan-out", "100,000 requests per second times 50 buyers gives a ceiling of 5 million calls per second. Assuming a 2 KB request and 1 KB reply, that is 120 Gbps combined before overhead. Limit buyers by yield, enforce partner quotas and shed low-value traffic before queues fill."],
      ["Roll out regional cells", "At 10M requests per day start with one redundant regional pool and a warm standby. At 1B per day use active regions, replicated rule snapshots, local auctions and replayable regional logs. Fail over new requests only. Reconcile by auction and impression ID."],
      ["Illustrative 30-day costs", "At 1B auctions per day and three 500-byte events each, expect 300k events per second at peak and 45 TB per month raw. Assume 10 buyers on average, 2 KB sent per bid at $0.02/GB, 100 instances at $200 and 45,000 GB at $0.02. Total $32,900 before replicas, analytics and support. Validate CPU with load tests."],
    ],
    match: /ad(?:vertising)? exchange|openrtb|programmatic advertising|bid requests/i,
    roles: {
      supply: ["external-client","Publishers and SSPs","Supply adapter","Describe display, video, native, app or TV inventory and consent."],
      edge: ["load-balancer","Regional ingress","Load shedding","Route to a healthy region and return no-bid when saturated."],
      filter: ["fraud-filter","Request screening","Consent and fraud rules","Reject malformed or invalid traffic and exclude unauthorized buyers."],
      auction: ["auction-engine","Auction engine","Deadline arbiter","Freeze bids at the cutoff, apply floors and auction rules and commit one winner."],
      config: ["cache","Local rule cache","Versioned snapshot","Pin partner eligibility and price rules for the auction lifetime."],
      control: ["backend-service","Publisher configuration","Rule publisher","Validate new floor and priority settings before rollout."],
      adapter: ["demand-adapter","Demand fan-out","Partner circuit breakers","Bound parallelism per buyer, cancel slow calls and ignore late responses."],
      buyers: ["external-client","DSPs and ad networks","Bid response","Return price, creative and currency against the auction ID."],
      events: ["event-stream","Tracking events","Partition by auction","Buffer win, impression, click, viewability and error records outside the deadline."],
      process: ["stream-processor","Event processing","Duplicate suppression","Deduplicate event IDs and account for late impressions with a watermark."],
      reports: ["data-warehouse","Reporting","Revenue rollups","Group delivery and revenue by publisher, advertiser and campaign."],
      ledger: ["reconciliation-ledger","Billing ledger","Settlement matcher","Compare partner statements with immutable billable events and post corrections."],
      monitor: ["observability","Exchange health","Deadline alarms","Track p99, partner timeouts, no-bids and consumer lag."],
    },
    paths: [
      ["supply","edge","OpenRTB request"],["edge","filter","Validate supply"],["filter","auction","Eligible request"],["auction","config","Rules snapshot","cache"],
      ["control","config","New rules","cache"],["auction","adapter","Deadline and buyers"],["adapter","buyers","Parallel bids"],["buyers","adapter","Bid responses"],
      ["adapter","auction","On-time bids"],["auction","supply","Winning ad or no-bid"],["auction","events","Auction result","event-stream"],["supply","events","Tracking beacon","event-stream"],
      ["events","process","Event batch","event-stream"],["process","reports","Aggregates","database-read-write"],["process","ledger","Billable facts","database-read-write"],["auction","monitor","Timing sample","event-stream"],
    ],
  },
  {
    name: "Software engineering factory",
    summary: "Requirements and authorized repository snapshots become versioned contracts. A scheduler runs only affected tasks, checks generated changes in isolated workspaces and requests human approval before release. Runtime comparisons feed discrepancies back for review.",
    tradeoffs: [
      ["Separate authority from inference", "Deterministic adapters parse source, resolve dependencies and run tests. Models propose requirements, designs and patches with evidence IDs. Reject missing references and incompatible schemas. People approve destructive migrations, permission changes and releases."],
      ["Propagate only affected changes", "A requirement revision invalidates linked contracts and their dependent tasks. Key outputs by tenant, input digest, tool version and policy. Retry from verified checkpoints. Compare observed call edges with the approved graph and open a review for unexplained drift."],
      ["Scale in stages", "Start with one scheduler, SQL task records and isolated runners. Add partitioned queues, expiring leases and content-addressed caches for production. For enterprise installations use tenant-specific keys, self-hosted execution pools, private model endpoints and signed audit exports. Shard large repositories by module and index deltas."],
      ["Illustrative 30-day costs", "Assume 25% average occupancy, 10 minutes per job, $0.12 per runner hour, 20k input tokens at $1 per million and 4k output at $5 per million. Per slot that is $21.60 compute and $43.20 inference monthly. At 100, 1,000 and 10,000 slots totals are $6,480, $64,800 and $648,000, excluding shared storage, retries and control plane."],
    ],
    match: /software factor(?:y|ies)|reverse engineering|agentic software|autonomous software engineering/i,
    roles: {
      portal: ["frontend-app","Organization workspace","Tenant access","Check project membership and capture requirements or authorized repository scope."],
      input: ["backend-service","Source ingestion","Evidence normalization","Parse specifications, diagrams, schemas and telemetry into source-linked records."],
      repo: ["repository","GitHub repositories","Commit snapshot","Pin a revision and supply only changed files for incremental analysis."],
      index: ["code-indexer","Language adapters","Syntax tree analysis","Resolve symbols and imports, then re-index only affected dependents."],
      graph: ["graph-database","Dependency graph","Cycle detection","Group circular imports and trace the impact of a change across services."],
      ir: ["architecture-ir","Architecture IR","Contract versions","Link intended APIs and observed components to requirements and source revisions."],
      retrieval: ["retrieval-service","Context retrieval","Token budget","Rank relevant contracts, tests and research evidence before model calls."],
      router: ["prompt-gateway","Model routing","Provider policy","Route bounded tasks to an approved model and validate its structured output."],
      tasks: ["workflow-engine","Task orchestration","Durable task graph","Schedule ready tasks by dependency and resume from verified artifact checkpoints."],
      agents: ["ai-agent","Specialist workers","Typed task contract","Propose specs, API diffs, code and test cases with evidence references."],
      runner: ["isolated-runner","Isolated build pool","Ephemeral workspace","Run untrusted changes with tenant quotas, restricted egress and no production keys."],
      checks: ["backend-service","Verification","Contract and test gates","Check schema compatibility, test outcomes, security findings and artifact hashes."],
      approval: ["approval-gate","Human approval","Digest authorization","Authorize reviewed changes only for the exact build and environment."],
      deploy: ["ci-cd-pipeline","Release pipeline","Canary rollout","Promote a signed artifact through GitHub checks and roll back on regressions."],
      drift: ["observability","Drift detection","Reconciliation","Compare runtime traces and code dependencies with the approved architecture revision."],
    },
    paths: [
      ["portal","input","Requirements and sources"],["repo","index","Changed files","async-message"],["index","graph","Symbols and imports","database-read-write"],
      ["input","ir","Versioned specification","database-read-write"],["graph","ir","Observed dependencies","database-read-write"],["ir","tasks","Contract change","control-plane"],
      ["tasks","retrieval","Affected scope","vector-retrieval"],["retrieval","ir","Related evidence","database-read-write"],["tasks","agents","Ready task","async-message"],
      ["agents","router","Bounded inference","model-inference"],["router","tasks","Proposed patch"],["tasks","runner","Immutable work item","async-message"],
      ["runner","checks","Build and test results"],["checks","approval","Verified digest","control-plane"],["approval","deploy","Approved release","control-plane"],
      ["deploy","drift","Runtime signals","event-stream"],["drift","tasks","Drift finding","async-message"],
    ],
  },
];

export function workloadFor(request: GenerationRequest) {
  if (request.templateId) return;
  const subject = [request.productType, request.prompt].filter(Boolean).join(" ");
  const workload = workloads.find(({ match }) => match.test(subject.slice(0, 350))) ?? workloads.find(({ match }) => match.test(subject));
  if (!workload) return;
  const nodes = Object.entries(workload.roles).map(([id, [type, name, operation, outcome]], index) => ({
    ...createNode(type, id, name, 40 + index % 4 * 360, 40 + Math.floor(index / 4) * 205),
    description: outcome, responsibilities: [operation, outcome],
  }));
  const connectors = workload.paths.map(([from, to, payload, type = "http-rest"], index) => ({
    ...createConnector("flow-" + index, from, to, type, payload),
    encryption: "TLS", authentication: "Scoped service or session identity",
    retryPolicy: type === "async-message" || type === "event-stream" ? "Deduplicate by event ID before retry" : "Retry only idempotent operations within deadline",
  }));
  return { name: workload.name, summary: workload.summary, tradeoffs: workload.tradeoffs, diagram: { nodes, connectors, assumptions: [] } };
}
