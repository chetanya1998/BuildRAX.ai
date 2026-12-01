import type { CaseStudy } from "./model";

type DesignHighlight = readonly [title: string, mechanism: string, takeaway: string, sourceIndex: number, inferred?: true];

const highlights: Record<string, readonly DesignHighlight[]> = {
  uber: [
    ["Index a city with hexagonal cells", "Uber’s H3 index encodes locations as cells at multiple resolutions. Nearby coordinates can be grouped at neighborhood or city scale for pricing and dispatch analysis.", "Choose a cell resolution based on candidate counts and test how search behaves at cell boundaries.", 1],
    ["Share the fulfillment lifecycle", "Uber’s Fulfillment Platform manages the authoritative state of trips and provider sessions across multiple mobility and delivery flows.", "Keep the shared lifecycle small and give each product room to enforce its own policies.", 0],
  ],
  airbnb: [
    ["Retrieve listings by learned similarity", "Airbnb uses embeddings to retrieve a relevant set of homes before later ranking stages. This makes it possible to search a large listing corpus within a limited compute and latency budget.", "Measure how many relevant results retrieval finds before spending time tuning the ranker.", 0],
    ["Recheck availability before confirming", "The reference design lets search use a fast index and checks the requested dates against the booking calendar before committing.", "Test two concurrent requests for the same dates and give the losing request a clear next step.", 2, true],
  ],
  zomato: [
    ["Make arrival time a shared service", "Zomato’s Time Microservice computes and distributes ETA across experiences. Its inputs include travel time, kitchen preparation, and changing buffers.", "Model preparation and travel separately so the estimate can change as work progresses.", 0],
    ["Recalculate when the order changes", "The reference design uses order and courier events to update the estimate as the restaurant and courier work in parallel.", "Keep the original promise and latest estimate separately so you can measure delays and explain them.", 0, true],
  ],
  "uber-eats": [
    ["Narrow candidates early in search", "Uber Eats describes improvements including product-level retrieval, early scoring, and changes to how results are assembled and streamed.", "Measure time to the first usable results and the quality of items dropped upstream.", 0],
    ["Reuse fulfillment across products", "Uber describes a shared platform that orchestrates orders across delivery and rides, with workflows adapted to individual offerings.", "Put order state transitions in one place and keep merchant or courier policies close to their own workflows.", 1],
  ],
  rapido: [
    ["Give safety reports trip context", "Rapido describes in-app support and tracked rides. The reference design links a report to the relevant trip and its latest available location.", "Keep safety submission available when a tracking update is delayed and limit who can read location history.", 0, true],
    ["Keep fare rules separate from dispatch", "The reference design isolates fare handling from the workflow that offers a ride to an available Captain.", "Make vehicle or region rules configurable and test ride assignment independently of payment collection.", 1, true],
  ],
  dropbox: [
    ["Index content blocks separately", "Magic Pocket maps block hashes to storage locations through a sharded MySQL index. Storage devices keep the bytes and a separate table tracks volume placement.", "Separate lookup metadata from large bytes and define when a write is durable enough to publish.", 1],
    ["Define how offline moves reconcile", "Dropbox’s Nucleus write-up uses simultaneous folder moves to explain how concurrent changes can produce a cycle if applied blindly.", "Test competing moves and reconnects against a small set of explicit filesystem rules.", 0],
  ],
  "google-drive": [
    ["Make sync resumable with change tokens", "The Drive API exposes a change feed. A client can keep its position and request the changes it missed after returning.", "Persist the last processed token only after applying that page of changes successfully.", 1],
    ["Give files stable identities", "Drive documents IDs for files and folders. Names and parent relationships are separate attributes that can change.", "Use stable IDs in integrations so renaming or moving a file does not break its references.", 0],
  ],
  slack: [
    ["Separate live sockets from channel fan-out", "Slack describes Gateway Servers managing client connections and Channel Servers distributing relevant updates to gateways.", "Scale persistent connections and message routing independently, and design a separate catch-up path after reconnects.", 0],
    ["Load large workspace data on demand", "Slack’s Flannel write-up describes an application-level edge cache designed to fetch workspace data lazily.", "Measure how much data is needed to start the app and cache the records users are likely to open next.", 1],
  ],
  notion: [
    ["Treat offline readiness as a guarantee", "Notion evolved a best-effort SQLite cache into persistent storage that tracks whether all records needed to render a page are available offline.", "Track a page’s dependencies and show it as ready only after every required record has arrived.", 1],
    ["Resolve edits at the level of content blocks", "Notion’s offline write-up describes moving eligible pages to a data model that can reconcile concurrent edits after reconnecting.", "Test independent offline edits and conflicts at the same location before assuming a merge rule works.", 1],
  ],
  figma: [
    ["Give a shared document its own session process", "Figma describes clients connecting over WebSockets to the process for their document. The server orders competing values for a property.", "Start with a clear ordering rule and decide which kinds of simultaneous edits need richer merging.", 0],
    ["Validate hierarchy changes on the server", "Figma describes server-side checks that stop reparenting operations from creating a cycle in a document’s object tree.", "Let the interface show immediate feedback and reconcile it if an authoritative hierarchy change is rejected.", 0],
  ],
  zoom: [
    ["Keep join decisions separate from media delivery", "The reference design puts admission and meeting permissions on one path and time-sensitive audio and video on another.", "Test access decisions independently from the transport’s behavior under packet loss.", 0, true],
    ["Treat the recording as a separate output", "Zoom’s cloud recording workflow gives users a processed artifact they can access after the meeting.", "Model recording state separately so live participants can continue while the recording is prepared.", 2],
  ],
  linear: [
    ["Catch up using a local checkpoint", "Linear keeps a local database and asks for changes after the last applied change ID when a client reconnects.", "Track which change was actually applied before moving the checkpoint forward.", 1],
    ["Route incoming issues through triage", "Linear’s Triage gives teams a designated place to review issues before they enter planned work.", "Separate intake from scheduling so teams can reject, merge, or reroute requests without distorting their backlog.", 2],
  ],
  jira: [
    ["Make status changes explicit transitions", "Jira’s workflow API exposes transitions between statuses and the configuration that governs them.", "Treat a status update as an action with conditions and test invalid transitions, including concurrent changes.", 0],
    ["Deliver issue events to integrations", "Jira exposes webhooks so an integration can receive selected issue changes.", "Make handlers repeatable and refetch the issue when the complete current state is needed.", 1],
  ],
  stripe: [
    ["Give one payment a persistent lifecycle", "Stripe’s PaymentIntent object represents a payment that may pass through additional authentication or multiple attempts before completion.", "Keep the provider’s payment identifier with the order and base fulfillment on confirmed payment state.", 0],
    ["Handle payment changes asynchronously", "Stripe webhooks deliver events to configured endpoints so the merchant can react even after the customer leaves checkout.", "Verify the signature before handling the event and make downstream fulfillment safe to retry.", 1],
  ],
  shopify: [
    ["Keep cart and checkout separate", "Shopify’s Storefront API exposes the cart and its checkout URL. A buyer can inspect or edit a cart before it becomes part of checkout.", "Give the cart its own lifetime and re-evaluate prices and availability at the commitment point.", 0],
    ["Track fulfillment separately from purchase", "Shopify documents fulfillment orders that represent work to be performed for purchased items.", "Keep shipment or pickup work separate from payment so a paid order can be fulfilled across locations.", 1],
  ],
  github: [
    ["Test the merge group against the current base", "GitHub’s merge queue checks queued changes in the context of the target branch and changes ahead of them.", "Treat a passing check as valid for the tested commit relationship and rebuild the group when its base changes.", 2],
    ["Keep job outputs beyond the runner lifetime", "GitHub Actions lets workflows upload artifacts for access after the job completes.", "Persist build evidence by run ID and decide which artifacts need different retention or access.", 1],
  ],
  cloudflare: [
    ["Separate shared cache from origin computation", "Cloudflare’s cache can serve a reusable response from the edge according to cache rules.", "Check the cache key and eligibility for personalized responses before increasing cache coverage.", 0],
    ["Run request code near the client", "Cloudflare Workers runs application logic on its edge network and can produce a response or make an upstream request.", "Place bounded request work at the edge and measure the extra round trips when code still needs the origin.", 1],
  ],
  twilio: [
    ["Select senders from a configured pool", "Twilio Messaging Services uses a sender pool to choose an eligible messaging identity for an outbound message.", "Keep routing and sender eligibility in configuration so callers can use one stable messaging interface.", 0],
    ["Separate message acceptance from delivery", "Twilio can send webhook status callbacks as messages move through their delivery lifecycle.", "Keep a state per message ID and make the callback handler safe if a state is reported twice.", 1],
  ],
  vercel: [
    ["Make each build a deployable version", "Vercel describes how builds produce deployments that can be inspected by URL and promoted into production.", "Retain the artifact for each version so a previous deployment can be selected without rebuilding it.", 1],
    ["Route requests through a delivery layer", "Vercel documents how its CDN handles requests for a deployment and checks cache eligibility along the request path.", "Plan cache behavior for static and dynamic responses independently and verify that it follows the selected deployment.", 2],
  ],
  datadog: [
    ["Split collection from forwarding", "The Datadog Agent separates running checks and collecting measurements from transmitting them. The Forwarder can buffer a bounded amount of metrics during interruptions.", "Decide what can be dropped if the buffer fills and expose that loss to operators.", 0],
    ["Evaluate alert rules separately from display", "Datadog Monitors evaluate conditions over telemetry and can notify configured recipients when those conditions are met.", "Define the evaluation window, how to treat missing data, and who owns the response.", 2],
  ],
};

export function caseDesignHighlights(study: CaseStudy) {
  return (highlights[study.id] ?? []).map(([title, mechanism, takeaway, sourceIndex, inferred = false]) => ({
    title, mechanism, takeaway, source: study.sources[sourceIndex], inferred,
  }));
}
