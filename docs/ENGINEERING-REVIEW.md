# Engineering review · five BuildRAX designs

[Open the local comparison gallery](http://127.0.0.1:3000/local-designs) · [Original briefs](../tests/workload-prompts.ts)

The baseline is the five saved AI outputs. I checked named responsibilities, directed edges, decisions and numerical requirements. A node description is insufficient evidence of a usable route. Recommendations below are independent review proposals. They are never passed to the generator. See the final section for what the second run actually delivered.

**Reading the numbers.** These are sizing exercises with illustrative USD unit rates, decimal GB and 30-day months. Replace rates with region, contract and utilization data. No deployment, benchmark, compliance certification or vendor quote is implied. The named products indicate the requested features. There is no claim about their internal architecture.

## 1. URL shortener · prevent stale redirects

[Original HLD](http://127.0.0.1:3000/local-designs?sample=shortener) · [Component map](http://127.0.0.1:3000/local-designs?sample=shortener&view=components)

**HLD.** Seven boundaries cover creation, resolution, edge, messaging, analytics, operations and clients. The only entry to analytics is from the event bus or deployment pipeline. A user cannot retrieve dashboard results through the API. The gateway appears to authenticate even anonymous redirects. The diagram sends clients straight to the gateway as well as through the CDN, leaving enforcement ambiguous. Database sharding at one million requests per day has no supporting load calculation.

**Components.** The 23 parts include an alias registry separate from the link registry. A crash between reservation and insert can leak an alias. Status and expiration are stored but there is no invalidation from URL Service to the resolver cache. Edge caching can silently bypass both deactivation and click counting. Location and device fields appear without an enrichment or retention policy.

**Proposed design**

- Public path — browser → edge → resolver → current mapping → temporary redirect. Validate expiry and active state before returning a destination. Handle missing or inactive links consistently. Set client cache rules explicitly. Start without cached HTTP redirects so that every accepted request can produce an event.
- Owner path — authenticated API → management service → one transaction with unique (domain, code), owner, URL, version and expiry. Retry generated collisions. Return a conflict for a taken custom name. Validate allowed URL schemes and enforce owner scope on deletes and dashboard reads.
- Publish invalidation in the same transaction via an outbox. Reject stale cache refills by version. Bound TTL by remaining lifetime. For strict immediate revocation, recheck the authoritative status before serving any cached hit. See [HTTP caching semantics](https://www.rfc-editor.org/rfc/rfc9111.html).
- Resolver → click stream → coarse location and device classification → daily aggregates. Deduplicate by event ID. Dashboard → owner check → aggregate query. Minimize stored identifiers and define retention.

**Budget.** 100k and 1M redirects/day average 1.16 and 11.57 requests/s. A hypothetical 20× peak reaches 23 and 232/s. Test a single hot alias separately. Proposed 95 ms budget excluding destination load is 25 network, 10 edge, 10 resolver, 30 lookup, 5 event enqueue and 15 margin. Start with redundant app instances and a managed SQL primary with standby. Add caching or replicas based on measured tail latency and read load. A primary failure should stop writes safely.

**Release check.** Race 100 creates for the same alias, deactivate during a cache fill, then replay a click batch. Expect one owner, no stale destination beyond the agreed revocation bound and no double count.

## 2. Hyperlocal delivery · make order state authoritative

[Original HLD](http://127.0.0.1:3000/local-designs?sample=delivery) · [Component map](http://127.0.0.1:3000/local-designs?sample=delivery&view=components)

**HLD.** Four actors, nearby search, orders, locations, payments, admin and notifications are represented. The purported MVP already needs Kafka and Kubernetes. The diagram omits the external processor, kitchen acknowledgement, rider assignment delivery and earnings path. It has no separate ten-million-user topology.

**Components.** Payment Orchestrator only writes to Payment Ledger. There is no callback into Order Service. Inventory has no persistence edge. Dispatch only queries location. Notification Queue has no delivery consumer. The outbox description promises exactly-once publication. Plan for duplicate delivery and idempotent consumers as recommended by [AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html).

| Stage | Synchronous work | Asynchronous work |
|---|---|---|
| MVP | Four clients → API → modular app → SQL with geospatial index. Reserve stock with expiry, snapshot menu version and price, create an order under a customer idempotency key, authorize payment. | SQL outbox → worker → restaurant inbox and push provider. Signed [payment webhooks](https://docs.stripe.com/webhooks) → deduplicated inbox → conditional state transition. GPS → latest location store → tracking subscribers. |
| Ten million users | Route by city to isolated regional groups. Separate catalog reads, order writes and location gateways. Replicate catalog reads, partition orders by city and order ID. | Partition events by order, maintain rider leases per city, send route instructions, record a delivery proof and earnings ledger, reconcile payouts. Keep cross-city reporting outside checkout. |

**Order contract.** Created → stock held → authorized → restaurant accepted → rider leased → collected → delivered. Persist a monotonically increasing order version. Capture at the agreed policy point. Reject stale transitions. Record each payment attempt against a stable order ID. Failed authorization releases stock. Unknown outcomes trigger provider lookup before retry. Restaurant rejection or exhausted rider search voids the authorization or triggers an idempotent refund for a captured charge. After a reconnect read the last confirmed version and replay newer updates. Deduplicate late rider acceptance with lease IDs. Persist refund-pending until reconciliation.

**Capacity and cost.** 20k orders/day average 0.23/s. If 25% arrive in 30 minutes, expect 2.78/s before bursts. 5k riders every five seconds produce 1,000 updates/s. Expire stale locations and coalesce updates per viewer. At 10M registered users, assume 10% active daily and the same 0.2 orders per active user, yielding 200k orders/day. Assuming 10× peak riders gives 10k updates/s. Illustrative monthly fixed compute and data subtotal at launch is 3 app/worker units × $40 + $180 replicated SQL + $60 location cache = $360. At ten city groups with 4 units each, $250 SQL and $100 cache per group, subtotal is $5,100. Add maps, messaging, payment fees, logs, bandwidth and shared recovery capacity. Test primary failover, payment outages and city-level isolation before expansion.

**Release check.** Submit checkout twice, delay the success webhook until after cancellation, disconnect the assigned rider and replay outbox messages. Require one order, one net financial outcome and at most one active rider.

## 3. Ad-supported streaming · connect publication, consent and playback

[Original HLD](http://127.0.0.1:3000/local-designs?sample=streaming) · [Component map](http://127.0.0.1:3000/local-designs?sample=streaming&view=components)

**HLD.** Encoding, origin, playback, pairing, ad decisions and analytics exist. Two client groups overlap. Android TV is ambiguous. There is no operator-to-CMS route or explicit regional recovery topology. An authenticated ingress conflicts with anonymous viewing unless guest sessions are defined.

**Components.** The CMS writes raw objects but has no catalog publish or delist edge. Ads cannot see the consent service and insertion never reaches the player or manifest. Recommendation reads lack a behavior input. Resume is described as a write. No cross-device conflict rule is shown. A video encoder alone cannot enforce rights or provide license delivery.

**Five paths to verify**

1. Operator or external feed → upload quarantine → validation → encoder → [HLS](https://developer.apple.com/streaming/) or DASH ladders → origin → publish catalog version only after media readiness. Delist by withdrawing access, revoking manifests and purging cached metadata.
2. Guest or account → search and recommendations → regional rights check → short-lived signed manifest → nearest CDN → adaptive player. Start conservatively, then adapt. Separate encrypted-content license access where needed. Feed recommendations from consented history with a popular-title fallback.
3. Break schedule → consent and eligibility → ad partner with deadline → creative validation → player pre/mid/post roll → impression and completion beacons. Skip unavailable ads or use house inventory. Do not delay startup indefinitely.
4. TV shows a short-lived, single-use pairing challenge → phone confirms device → bind session → read resume checkpoint with version → persist newer session progress. Reject expired challenges. Support an anonymous device without mandatory signup.
5. Client → event queue → deduplication and aggregation → quality, catalog and advertiser reports. Alert on time to first frame, rebuffering, ad errors and regional cache misses.

**Capacity.** Assume 5 Mb/s mean delivered bitrate. 500k viewers require 2.5 Tb/s before overhead. At 98% byte hits, aggregate origin demand is about 50 Gb/s. Size live failover for a cold cache. A 10k-hour catalog at 20 Mb/s total encoded ladder plus 30 Mb/s source requires 225 TB per copy or 450 TB across two copies. Target startup of 1.85 s under suitable network conditions with 250 ms session, 250 rights/manifest, 200 ad decision, 850 first chunk and 300 decode. Measure across TV and mobile networks.

**Illustrative monthly costs.** Ten viewing hours per MAU × 2.25 GB/hour × $0.02/GB gives $0.45 per MAU. Fixed replicated storage at $0.02/GB-month adds $9,000. Assume $2,000 platform baseline and $0.03 per MAU for APIs, analytics and processing. Excludes initial catalog transcode, premium licenses, external ads and support.

| MAU | Delivered data | CDN | Total |
|---:|---:|---:|---:|
| 100k | 2.25 PB | $45k | $59k |
| 1M | 22.5 PB | $450k | $491k |
| 10M | 225 PB | $4.5M | $4.811M |
| 50M | 1.125 EB | $22.5M | $24.011M |

At 50M MAU this assumption implies about 694k **average** viewers, above the 500k peak. Treat this as a higher-demand scenario. With a hard 500k ceiling, 7.2 hours per MAU per month is the theoretical maximum at flat load. For a 2× peak-to-average factor plan for at most 3.6 hours or raise peak capacity.

**Launch decision.** One managed CDN, dual origins and client-side ad insertion minimize fixed effort. Multi-CDN traffic steering and server-side stitching improve regional resilience and device consistency at higher complexity. Add them when failover tests, fill rates or delivery contracts justify it. Test region loss mid-stream, consent withdrawal mid-session, replayed QR codes and ads timing out.

## 4. Ad exchange · keep money and monitoring off the auction clock

[Original HLD](http://127.0.0.1:3000/local-designs?sample=exchange) · [Component map](http://127.0.0.1:3000/local-designs?sample=exchange&view=components)

**HLD.** The original separates telemetry and billing from the auction. But the client group ends at publisher devices. There is no explicit SSP ingress, external DSP/network endpoint or buyer reporting surface. The adapter names alone cannot show how an external partner fails. A direct auction-database write and per-bid secret reads threaten the deadline.

**Components.** The graph sends normalized bids back from each adapter, yet none connects to a bidder. The configuration cache points back to the configuration service for a database read. There is no durable auction-win event joining beacons to financial state. The stated 80 ms adapter timeout plus 20 ms overhead leaves no reserve. Distinguish the [OpenRTB auction contract](https://github.com/InteractiveAdvertisingBureau/openrtb2.x/blob/main/2.6.md) from video creative markup.

**Suggested p99 budget**, measured from regional intake to response, excluding the publisher network. Admission and validation 6 ms → cached policy, consent and fraud 9 → build and send bids 5 → parallel wait 58 → normalize and decide 8 → serialize and return 5 → headroom 9. Carry one absolute deadline including upstream limits. Measure end-to-end percentiles under load. These allocations are targets.

- Publisher or SSP → regional intake → local policy snapshot → eligible adapters → explicit external bidders. Normalize currency, floors, creative validity and deal priority under a versioned policy. Select first-price or contractual strategy. Atomically finalize once per auction and impression. Discard late bids. Return no-bid on missing consent or exhausted budget where required.
- Bound concurrent calls per partner, reuse connections, stagger breaker probes and shed low-priority fan-out before dropping whole auctions. On region loss redirect new traffic to healthy capacity. Never rerun an already-finalized auction elsewhere.
- Win record and signed event identifiers → durable stream. Join impression, click, viewability and error events by auction, impression, event type and source event ID. Apply bounded lateness and explicit corrections. Separate publisher and advertiser reporting permissions. Match billable events to partner statements and immutable ledger postings. Replays must produce no additional charge.
- When lag grows, shed debug samples first. Preserve billable records, back up the ledger and test point-in-time recovery. Keep last good versioned configuration per region and expire unsafe policy snapshots.

**Capacity envelope.** 1B/day averages 11,574 requests/s. At 100k/s peak × 50 partners, fan-out reaches 5M outbound calls/s and about 290k in flight at a full 58 ms wait. At 2 KB sent and 1 KB received per partner, peak payload is 80 Gb/s out and 40 Gb/s in, excluding transport overhead. At 3 events per auction and 2 KB/event, budget 300k events/s peak, 6 TB/day and 540 TB for 90 days before replication. Do not log all bid payloads by default.

**Example monthly subtotal.** Assume 8 average partners, 30B auctions, 2 KB sent per partner and $0.02/GB egress. That is 480 TB and $9,600. At $0.02/GB-month steady-state raw retention adds $10,800. If measured throughput were 2,500 auctions/s per unit at the target fan-out, 40 active units plus 50% spare at $0.20/hour × 720 hours adds $8,640. Total $29,040 before databases, event processing, replicas, support and failover. At 50 partners on every request the same network line alone reaches $60,000. Benchmark adapter throughput before committing.

**Migration and test.** At 10M/day start with redundant regional workers and a managed event pipeline. At 100M isolate noisy partners, partition event consumers and warm regional policy caches. At 1B deploy independent regions, replicate configuration, rehearse failover and load-test skewed traffic. Replay duplicate wins, delayed bids, a stalled DSP and stream outage together. Check one winner, bounded memory, deadline compliance and balanced ledger.

## 5. Software factory · finish the loop from requirement to deployment

[Original HLD](http://127.0.0.1:3000/local-designs?sample=factory) · [Component map](http://127.0.0.1:3000/local-designs?sample=factory&view=components)

**HLD.** Six systems cover intake through inference. Missing as dedicated boundaries are orchestration, execution, governance, deployment and continuous feedback, the final five requested layers. A validator and audit log partially cover governance. The two canvases do not constitute the eight requested perspectives.

**Components.** The model routes inference → reranker → prompt gateway without a code, test or deployment output. The runtime analyzer has no telemetry source. Repository ingestion has no reverse path for approved pull requests. There is no executable dependency scheduler, checkpoint store, isolation controller, artifact store, signed release or rollback path. A generic document database does not demonstrate replay safety.

### Proposed views and contracts

| View | What should be visible |
|---|---|
| System context | Founder, product, engineer, architect and approver → tenant workspace. Git host, model providers, research sources and runtime are external. |
| Containers | Control API, ingest workers, analysis pool, versioned IR, retrieval, model gateway, workflow engine, runners, policy service, release controller and telemetry reconciler. |
| Components | Parser registry, changed-file index, DAG scheduler, lease table, budget manager, test executor, evidence store, approval log and drift comparator. |
| Deployment | Managed control plane plus isolated worker pools and customer-local connectors. Self-hosted installation mirrors the job API with local storage, model endpoints and private runners. |
| Data lineage | Requirement revision → IR diff → API and schema revisions → task → commit → tests → artifact digest → approval → deployment → traces. Keep parent hashes and tool versions. |
| Security boundaries | Tenant-scoped indexes and encryption, short-lived repository permissions, per-job disposable environment, explicit egress policy, separate signed release authority. Untrusted repository content cannot grant permissions. |
| Agent communication | Planner submits typed tasks. Architecture, implementation, review and test roles exchange artifact references through the scheduler. Policy validates outputs. Only the release controller consumes recorded approval. |
| Repository dependencies | Module → import, call, API or data dependency → affected downstream modules. Preserve static and observed edges separately. Collapse cycles for analysis and reject cyclic execution plans before dispatch. |

**Forward sequence.** A product revision creates a new spec version. Compare against the last accepted IR and identify dependent API, schema and test owners. Recompute impacted tasks. Dispatch ready tasks with tenant, job, task, input digest, tool version, deadline, lease generation and token cap. Validate proposed patches against contracts. Execute builds and tests in isolated workers. Record a [provenance attestation](https://slsa.dev/spec/v1.1/provenance) and approve the exact artifact, target and policy version. Release via canary. Revert to a known-good digest when error or latency thresholds fail. Require an explicit data migration rollback or forward-fix plan.

**Reverse sequence.** Authorize and pin a revision. Ingest source, API specs, schemas, infrastructure, diagrams, interface captures and sanitized logs. Run language adapters for Python, JS, TS, Java, Go, Rust, C# and C++. Cache by content hash plus parser and build configuration. For 10M lines, partition by module and invalidate reverse dependencies when exported interfaces change. Merge traces with static dependencies into an observed graph. Diff intended versus observed edges per revision and environment. Record evidence for missing calls, forbidden dependencies and schema drift. Treat absent trace samples as unknown. Require an approved change before updating the intended graph.

**Execution rules.** Deterministic workers own parsing, dependency closure, compilation, tests, policy and arithmetic. Models propose ambiguous requirements, alternatives and patches with evidence. Human approval gates sensitive data access, merges, destructive changes and production releases. Save step outputs before acknowledging work. On interruption, resume only incomplete tasks with new leases. Reject stale completions and bound retries. Limit concurrency and tokens per tenant. Validate citations, reject unsupported tool actions and run independent tests to catch hallucinations.

**Example time budgets.** Interactive submission 500 ms including 100 ms auth, 150 persistence, 100 queue and 150 margin. Asynchronous incremental job target 10 minutes with 30 s admission, 60 ingest, 90 analysis, 20 graph and retrieval, 120 inference, 180 build/test, 40 policy and artifact signing, 60 spare. Full scans, human wait and rollout have separate clocks. Assume a 10-minute canary and 2-minute rollback target after detection. Measure queue time and cold starts separately.

**Capacity and costs.** Assume average, sustained concurrency with 10-minute jobs. Each job consumes 2 vCPU and 4 GB for the full duration at a combined hypothetical $0.09 per worker-hour. Allow 30% overhead for shared infrastructure. Model input 20k tokens at $0.40/M and output 4k tokens at $1.60/M total $0.0144 per job. Rates are examples, not claims about a deployed model. Monthly jobs = concurrency × 6 × 720.

| Concurrent jobs | Jobs/month | Compute + overhead | Inference | Monthly subtotal |
|---:|---:|---:|---:|---:|
| 100 | 432,000 | $8,424 | $6,221 | $14,645 |
| 1,000 | 4.32M | $84,240 | $62,208 | $146,448 |
| 10,000 | 43.2M | $842,400 | $622,080 | $1,464,480 |

At 10k concurrent jobs, budget 20k vCPU, 40 TB memory, 16.7 job starts/s and 400k model tokens/s on average. A peak-only target with 20% utilization changes variable spend materially. Price retained repository snapshots, full builds, external research, dedicated clusters, model retries and human support separately. Isolate large tenants and reserve provider quotas across 100k organizations.

**Migration and release check.** MVP uses one region, SQL-backed task leases, managed storage and ephemeral workers. Production separates queues by workload, partitions tenants, adds secondary recovery and supports model failover. Enterprise adds private worker pools, self-hosted adapters and regional policy. Migrate with versioned contracts, shadow runs, digest comparisons and tenant-by-tenant cutovers. Kill a worker after upload, replay its completion and change the approved commit. Require no duplicate release and a fresh approval for new content.

## What changed in the generator

Previously, all links could be structurally valid while the customer was unable to finish a task. A generic target of 14–20 parts and 2–4 decisions also competed with coverage of longer briefs. The revised prompt asks for lifecycle stages, explicit external handoffs, requested stages, numerical assumptions and limits. The model supplies the workflow transitions, including payloads and transport, and additional supporting links. The compiler derives the two views and records the specific link behind each step. Reversing a declared path without reversing its connectors now fails validation. Existing designs without workflows still load.

During the rerun, the initial shortener and delivery attempts produced invalid designs or provider errors. The first schema asked for a graph and separate paths, which could disagree. The implementation then changed to generating each workflow transition once. Streaming encountered timeout and free quota exhaustion. The last two prompts could not run live again. No new provider result passed all checks in this round.

The five **engineering revisions** below are manually edited copies of the earlier model outputs. They are not examples supplied to the generator. The tests verify structure, projection and rendering, not business correctness. A model can still omit a whole workflow, make an incorrect cost estimate or assign a misleading label. The notes describe staged deployments and specialized views. Only HLD and component diagrams are interactive. No separate production environments, load tests or code deployments were created.

[Portable diagrams and 31 walkthroughs](./REVIEWED-DESIGNS.md) · [Interactive gallery](http://127.0.0.1:3000/local-designs)
