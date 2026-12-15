export const briefs = [
`Design a system architecture for a URL-shortening platform similar to Bitly.

Users should be able to:
- Enter a long URL and generate a unique short URL.
- Access the original website using the short URL.
- Create custom URL aliases.
- View the number of clicks, visitor locations and device types.
- Set an expiration date for shortened URLs.
- Delete or deactivate existing URLs.

The platform should initially support 10,000 daily active users and 100,000 daily redirection requests, with the capability to scale to 1 million daily requests.

The redirection process should ideally take less than 100 milliseconds, excluding the destination website's loading time.

Design the complete system architecture, including frontend, backend, database, data flow, security, caching, analytics and deployment infrastructure.

Identify potential bottlenecks and explain how the architecture should evolve as traffic increases.`,
`Design the complete system architecture for a hyperlocal food delivery platform similar to Swiggy or DoorDash.

The platform will have four types of stakeholders:
- Customers
- Restaurants
- Delivery partners
- Platform administrators

Customers should be able to discover nearby restaurants, browse menus, place orders, make payments, track delivery partners in real time, cancel orders and request refunds.

Restaurants should be able to manage menus, inventory, pricing, availability and incoming orders.

Delivery partners should receive delivery assignments, navigate to restaurants and customers, update delivery status and track earnings.

The platform should support:
- 100,000 daily active users.
- 20,000 daily orders.
- 5,000 concurrent delivery partners.
- Live location updates every five seconds.
- Sudden traffic spikes during lunch and dinner.
- Expansion across multiple cities.

Design the system architecture covering all applications, backend services, databases, real-time communication, geospatial search, payment processing, notifications, delivery assignment and administrative operations.

Explain how the system handles failed payments, duplicate orders, unavailable delivery partners, restaurant cancellations, network failures and inconsistent order states.

Show synchronous and asynchronous communication separately. Identify critical dependencies, single points of failure, infrastructure requirements and scaling costs.

Provide an MVP architecture and a separate architecture for scaling to 10 million users.

Avoid unnecessary infrastructure and prioritize simplicity and cost efficiency.`,
`Design a global, advertising-supported video streaming platform similar to Netflix, Tubi and Amazon Prime Video.

The platform should support:
- Android and iOS applications.
- Web browsers.
- Roku TV.
- Amazon Fire TV.
- Android TV.
- Cross-device playback and QR-based device connectivity.

Users should be able to browse movies and series, search content, resume playback across devices, receive personalized recommendations and watch content without mandatory registration.

The business will monetize through video advertisements, including pre-roll, mid-roll and post-roll advertisements, with integrations to external advertising platforms.

A content management system should allow administrators to upload videos, ingest content from external sources, manage metadata, publish or delist content, configure advertising rules and monitor content performance.

System requirements:
- 1 million monthly active users at launch.
- Scale to 50 million monthly active users.
- Support 500,000 concurrent video streams at peak.
- Support multiple video resolutions from 360p to 4K.
- Target video startup latency below two seconds under suitable network conditions.
- Adaptive streaming based on network quality.
- Regional content restrictions.
- Privacy compliance and consent management.
- Multi-region availability and disaster recovery.

Design the end-to-end system architecture from content ingestion to video playback, advertising delivery, analytics and infrastructure monitoring.

Show separate data flows for content ingestion, video streaming, advertising requests, cross-device connectivity and user analytics.

Identify infrastructure bottlenecks, bandwidth requirements, storage requirements, CDN strategy, caching strategy and failure recovery mechanisms.

Estimate monthly infrastructure costs at 100,000, 1 million, 10 million and 50 million monthly active users. Explicitly state all assumptions.

Compare at least two architecture approaches and recommend the most cost-efficient approach for the initial launch without compromising future scalability.`,
`Design a globally distributed real-time programmatic advertising exchange that connects publishers, advertisers, SSPs, DSPs and advertising networks.

The platform should support display, video, native, mobile application and connected TV advertising.

Whenever a publisher generates an advertising opportunity, the platform should:
1. Receive and validate the advertising request.
2. Identify publisher configurations and eligible demand partners.
3. Evaluate consent, targeting, geographical and pricing rules.
4. Send bid requests to multiple eligible demand partners.
5. Collect and evaluate bid responses within a strict deadline.
6. Select the winning advertisement.
7. Return the advertisement to the publisher.
8. Track impressions, clicks, revenue, viewability and advertising errors.

System requirements:
- 1 billion advertising requests per day.
- Peak traffic of 100,000 incoming requests per second.
- Support up to 50 eligible demand partners per request.
- Complete the exchange-side auction within 100 milliseconds at p99.
- Support multiple auction strategies, price floors and demand prioritization.
- Real-time fraud detection and invalid traffic filtering.
- Publisher-level and advertiser-level reporting.
- Support OpenRTB, VAST and third-party advertising integrations.
- Multi-region deployment with geographical traffic routing.
- Financial reconciliation between publishers and demand partners.
- Graceful degradation when external partners become unavailable.

Design the complete architecture, including the real-time auction engine, configuration management, demand adapters, distributed caching, event ingestion, stream processing, analytical databases, billing, fraud detection and monitoring.

Separate the latency-sensitive auction path from non-critical background processing.

Calculate approximate peak outbound request volume, network throughput, event processing requirements, storage growth and infrastructure costs.

Identify race conditions, duplicate events, late bid responses, cascading failures, backpressure, revenue discrepancies and data consistency issues.

Design mechanisms for circuit breaking, traffic throttling, load shedding, timeout management, failover and disaster recovery.

Explain how the architecture should evolve from 10 million to 1 billion daily advertising requests.`,
`Design an enterprise-grade autonomous AI software factory capable of understanding, designing, building, testing, deploying, reverse-engineering and continuously improving software systems.

The platform should serve technical founders, product managers, software engineers, architects and enterprise engineering teams.

Users should be able to provide inputs through:
- Natural-language product requirements.
- Product requirement documents and PDFs.
- Existing GitHub repositories.
- API documentation.
- Database schemas.
- Infrastructure configuration files.
- Architecture diagrams.
- Existing application interfaces.
- Runtime logs and telemetry.

The system should support two primary workflows.

**Workflow A: Forward Engineering**

Convert product requirements into structured specifications, system architectures, database schemas, API contracts, engineering tasks, source code, automated tests and deployable applications.

**Workflow B: Reverse Engineering**

Ingest existing authorized software repositories and runtime information, identify components, reconstruct architecture, trace dependencies, generate data-flow diagrams, detect architectural bottlenecks, identify technical debt and recommend modernization strategies.

The platform should support Python, JavaScript, TypeScript, Java, Go, Rust, C# and C++ repositories through extensible language adapters.

Build an architecture that includes:
- Multi-format ingestion and parsing.
- Abstract syntax tree analysis.
- Static and dynamic code analysis.
- Dependency graph generation.
- A language-independent architecture intermediate representation.
- Architecture visualization and version comparison.
- Semantic search and contextual retrieval.
- Token optimization and context compression.
- Internet research and current infrastructure pricing retrieval.
- Multi-model AI routing.
- Specialized agents for product, architecture, engineering, security, testing and deployment.
- Agent orchestration and task dependency management.
- Isolated code execution environments.
- Automated architecture validation.
- Infrastructure cost estimation.
- Human approval checkpoints.
- CI/CD and GitHub integration.
- Deployment and runtime monitoring.
- Automated feedback loops.
- Architecture drift detection.
- Rollback and recovery mechanisms.
- Multi-tenant isolation and enterprise access control.
- Audit trails and evidence provenance.

System requirements:
- Support 100,000 registered organizations.
- Support 10,000 concurrent software analysis or generation jobs.
- Process repositories containing up to 10 million lines of code.
- Support incremental analysis instead of repeatedly processing entire repositories.
- Allow users to switch between multiple AI model providers.
- Maintain strict isolation between customer repositories and execution environments.
- Minimize AI token consumption by delegating deterministic tasks to specialized non-AI components.
- Support both cloud-hosted and enterprise self-hosted deployment.
- Recover interrupted workflows without restarting completed tasks.
- Prevent unauthorized code modifications and deployments.

Design the complete system architecture across the following layers:
1. User interaction and control plane.
2. Ingestion and normalization.
3. Code intelligence and reverse engineering.
4. Architecture intermediate representation.
5. Knowledge and context management.
6. AI inference and model routing.
7. Agent orchestration.
8. Execution and sandboxing.
9. Validation and governance.
10. Deployment and observability.
11. Continuous improvement and feedback.

Generate separate architectural views for system context, containers, components, deployment, data flow, security boundaries, agent communication and repository dependencies.

Explain how a change in product requirements propagates through architecture, engineering tasks, source code, tests and deployment.

Explain how the system detects inconsistencies between intended architecture and actual implementation.

Identify which operations should be deterministic, which require AI reasoning and which require human approval.

Identify potential bottlenecks, cascading failures, security risks, resource constraints, circular dependencies and agent hallucination risks.

Estimate infrastructure and AI inference costs at 100, 1,000 and 10,000 concurrent jobs, with explicit workload assumptions.

Provide an MVP architecture, a production-grade architecture and an enterprise-scale architecture, including migration paths between them.

Do not generate a generic collection of AI agents. Design an operational software engineering system with explicit contracts, state management, dependency resolution, execution boundaries and verifiable outputs.

Provide component-level architecture, request sequence diagrams, data lineage, deployment topology, dependency graphs and a latency budget for each critical component.`,
];
