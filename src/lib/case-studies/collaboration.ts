import type { CaseStudy } from "./model";

export const collaborationStudies = [
  {
    id: "dropbox", name: "Dropbox", category: "Team collaboration",
    summary: "Trace desktop file sync, block storage, sharing permissions, and version recovery.",
    tradeoff: "Independent content and metadata let devices transfer changed blocks efficiently. Publish a file revision only after the blocks it references are durable.",
    evidence: "Dropbox Engineering documents the Nucleus sync engine and Magic Pocket block storage. Dropbox Help explains sharing and recovery behavior.",
    sources: [
      ["Dropbox Engineering · Nucleus sync engine", "https://dropbox.tech/infrastructure/rewriting-the-heart-of-our-sync-engine"],
      ["Dropbox Engineering · Magic Pocket", "https://dropbox.tech/infrastructure/inside-the-magic-pocket"],
      ["Dropbox Help · Shared links", "https://help.dropbox.com/share/share-outside-dropbox"],
      ["Dropbox Help · Version history", "https://help.dropbox.com/delete-restore/version-history-overview"],
    ],
    columns: [
      [["desktop", "desktop-app", "Desktop folder"], ["second", "desktop-app", "Second device"], ["web", "browser", "Dropbox web"]],
      [["sync", "backend-service", "Sync engine"], ["edge", "api-gateway", "File API"]],
      [["revision", "microservice", "File revisions"], ["transfer", "backend-service", "Block transfer"], ["share", "policy-engine", "Sharing permissions"], ["changes", "event-stream", "File changes"]],
      [["blocks", "object-storage", "Content blocks"], ["tree", "relational-database", "Folder and revision metadata"], ["grants", "relational-database", "Access grants"]],
    ],
    features: [
      ["Sync a changed file", "The desktop sync engine reconciles its local folder with the remote file tree, transfers needed content, and commits the next revision.", "The cloud records the new file version with the content it needs to reconstruct it.", [
        ["desktop", "sync", "control-plane", "Detect a local file change"], ["sync", "edge", "http-rest", "Request a revision update"], ["edge", "transfer", "object-transfer", "Send the blocks needed for the update"], ["transfer", "blocks", "object-transfer", "Store content blocks"], ["edge", "revision", "http-rest", "Commit the file revision"], ["revision", "tree", "database-read-write", "Update the path and block references"],
      ]],
      ["Bring another device up to date", "A device catches up to its last known revision and fetches only the content needed for its local copy.", "Both devices can converge on the latest folder tree after being offline.", [
        ["revision", "changes", "event-stream", "Publish the revision change"], ["changes", "second", "websocket", "Tell the second device that a file changed"], ["second", "edge", "http-rest", "Request the updated revision"], ["edge", "transfer", "object-transfer", "Fetch missing content blocks"], ["transfer", "blocks", "object-transfer", "Read the stored blocks"],
      ]],
      ["Share a file or folder", "A sharing request grants access or creates a link. When someone opens it, the system checks the current policy.", "The recipient gets the access allowed by the link or account grant.", [
        ["web", "edge", "http-rest", "Share or open a file"], ["edge", "share", "control-plane", "Check or change the access policy"], ["share", "grants", "database-read-write", "Read or update permissions"], ["share", "revision", "http-rest", "Allow access to the permitted revision"],
      ]],
      ["Recover an older version", "Version history maps a file to older revisions so the user can restore one still within retention.", "The restored version becomes available and can sync to other devices.", [
        ["web", "edge", "http-rest", "Request a version restore"], ["edge", "revision", "http-rest", "Find the requested version"], ["revision", "tree", "database-read-write", "Record the restored revision"], ["revision", "changes", "event-stream", "Publish the revision change"],
      ]],
    ],
  },
  {
    id: "google-drive", name: "Google Drive", category: "Team collaboration",
    summary: "Model upload, file search, permission checks, and incremental change tracking across devices.",
    tradeoff: "Query indexes and change notifications can lag. File reads need to evaluate the latest access rules after a grant is revoked.",
    evidence: "The Drive API documents stable file IDs, uploads, permissions, and change resources. This canvas models those API-visible behaviors.",
    sources: [["Google for Developers · Files and folders", "https://developers.google.com/workspace/drive/api/guides/about-files"], ["Google for Developers · Drive API resources", "https://developers.google.com/workspace/drive/api/reference/rest/v3"]],
    columns: [
      [["client", "browser", "Drive client"], ["integration", "external-client", "Sync integration"]],
      [["edge", "api-gateway", "Drive API"]],
      [["files", "backend-service", "File operations"], ["policy", "policy-engine", "Access policy"], ["search", "retrieval-service", "File search"], ["changes", "event-stream", "Change feed"]],
      [["metadata", "relational-database", "File and folder metadata"], ["bytes", "object-storage", "Uploaded content"], ["index", "search-index", "Search index"], ["grants", "relational-database", "Permission records"]],
    ],
    features: [
      ["Upload a file", "The upload accepts bytes and records file attributes such as its name and parent folder.", "A file with a stable ID is available for later access.", [["client", "edge", "http-rest", "Start or resume an upload"], ["edge", "files", "http-rest", "Create the file"], ["files", "bytes", "object-transfer", "Store uploaded bytes"], ["files", "metadata", "database-read-write", "Save the file ID and parent"]]],
      ["Find files and folders", "Search narrows results using metadata such as name, type, and folder while checking what the caller can see.", "The response lists only accessible matches for the search.", [["client", "edge", "http-rest", "Search for a file"], ["edge", "search", "http-rest", "Apply file filters"], ["search", "index", "database-read-write", "Look up matching entries"], ["search", "policy", "control-plane", "Remove entries the caller cannot access"]]],
      ["Share and revoke access", "A file owner updates a user, group, or link permission. Access checks account for the current file and folder rules.", "A reader or editor gets only the access currently granted to them.", [["client", "edge", "http-rest", "Update who can access a file"], ["edge", "policy", "control-plane", "Validate the permission change"], ["policy", "grants", "database-read-write", "Save or revoke the grant"]]],
      ["Catch up on changes", "An integration keeps its last change token and asks for additions, updates, or removals since that point.", "The integration can refresh its local list and continue from the next token.", [["files", "changes", "event-stream", "Record a file change"], ["integration", "edge", "http-rest", "Request changes since the last token"], ["edge", "changes", "http-rest", "Read the next page of changes"]]],
    ],
  },
  {
    id: "slack", name: "Slack", category: "Team collaboration",
    summary: "See how channel messages reach connected users and how presence, history, and app events complement the live path.",
    tradeoff: "Use fast channel fan-out for online users and durable history for reconnects. Access checks still apply when replaying older messages.",
    evidence: "Slack Engineering describes Admin, Channel, Gateway, and Presence Servers. History storage and integration boundaries are simplified in this model.",
    sources: [["Slack Engineering · Real-time messaging", "https://slack.engineering/real-time-messaging/"], ["Slack Engineering · Flannel application edge cache", "https://slack.engineering/flannel-an-application-level-edge-cache-to-make-slack-scale/"]],
    columns: [
      [["sender", "frontend-app", "Sending Slack client"], ["receiver", "frontend-app", "Receiving Slack client"], ["app", "external-client", "Installed app"]],
      [["api", "api-gateway", "Workspace API"], ["gateway", "websocket-gateway", "Gateway Server"]],
      [["admin", "backend-service", "Admin Server"], ["channel", "backend-service", "Channel Server"], ["presence", "microservice", "Presence Server"], ["events", "event-router", "App event routing"]],
      [["history", "relational-database", "Channel history"], ["status", "cache", "Active presence"]],
    ],
    features: [
      ["Send a channel message", "A message is routed to the server responsible for that channel and forwarded through gateways with connected viewers.", "A connected channel member receives the new message.", [["sender", "api", "http-rest", "Post a channel message"], ["api", "admin", "http-rest", "Resolve the channel"], ["admin", "channel", "grpc", "Route to the channel owner"], ["channel", "gateway", "pub-sub", "Fan out the message"], ["gateway", "receiver", "websocket", "Deliver to the connected client"]]],
      ["Recover channel history", "A returning client loads durable messages to fill gaps after a disconnect.", "The user can read previously saved messages and then resume live updates.", [["channel", "history", "database-read-write", "Persist the message"], ["receiver", "api", "http-rest", "Request recent messages"], ["api", "history", "database-read-write", "Read permitted channel history"]]],
      ["Show who is active", "Presence updates are sent for the people a user is watching so every client need not track the entire workspace.", "Visible teammates gain an up-to-date activity indicator.", [["sender", "gateway", "websocket", "Set current connection activity"], ["gateway", "presence", "grpc", "Update presence and subscriptions"], ["presence", "status", "cache", "Keep recent presence"], ["presence", "receiver", "websocket", "Show relevant presence changes"]]],
      ["Notify a workspace app", "Eligible channel activity is turned into an event for apps with matching access and subscriptions.", "The app can act on the event independently of chat delivery.", [["channel", "events", "pub-sub", "Publish channel activity"], ["events", "app", "http-rest", "Deliver the subscribed event"]]],
    ],
  },
  {
    id: "notion", name: "Notion", category: "Team collaboration",
    summary: "Follow block edits, database views, offline replay, and page sharing in a workspace.",
    tradeoff: "A common block model supports flexible pages, but cached page state and permissions need careful handling when edits arrive from disconnected devices.",
    evidence: "Notion Engineering describes its block model and offline implementation. Query and sharing service boundaries are represented as reference design choices.",
    sources: [["Notion Engineering · The block data model", "https://www.notion.com/blog/data-model-behind-notion"], ["Notion Engineering · How offline mode works", "https://www.notion.com/blog/how-we-made-notion-available-offline"]],
    columns: [
      [["editor", "frontend-app", "Workspace editor"], ["reader", "browser", "Shared reader"]],
      [["local", "cache", "Local page state"], ["edge", "api-gateway", "Workspace API"]],
      [["blocks", "backend-service", "Block changes"], ["views", "retrieval-service", "Database views"], ["access", "policy-engine", "Page access"]],
      [["store", "relational-database", "Block graph"], ["queue", "event-stream", "Block change history"], ["grants", "relational-database", "Workspace grants"]],
    ],
    features: [
      ["Edit a page", "Text, images, and other blocks form a page. The editor submits changes to the affected blocks.", "The current page can be assembled from the saved block records.", [["editor", "edge", "http-rest", "Submit a block edit"], ["edge", "blocks", "http-rest", "Apply block operations"], ["blocks", "store", "database-read-write", "Save the changed blocks"], ["blocks", "queue", "event-stream", "Publish the block change"]]],
      ["Filter and sort a database", "A database view uses its settings to choose which pages to show and how to order them.", "Different views can display the same underlying records.", [["editor", "edge", "http-rest", "Open a filtered view"], ["edge", "views", "http-rest", "Apply saved view settings"], ["views", "store", "database-read-write", "Read matching records"]]],
      ["Work offline and reconnect", "The editor writes to its local page state while offline, then submits the pending changes when connected again.", "Local edits can reach the shared page and the client can catch up on remote updates.", [["editor", "local", "cache", "Keep a local edit"], ["local", "edge", "http-rest", "Send pending edits on reconnect"], ["edge", "blocks", "http-rest", "Reconcile the block history"], ["blocks", "queue", "event-stream", "Publish the block change"]]],
      ["Share a page", "A page request checks workspace membership or a page-specific grant before loading its content.", "A shared reader gets the access granted for that page.", [["reader", "edge", "http-rest", "Open the shared page"], ["edge", "access", "control-plane", "Check permission to open the page"], ["access", "grants", "database-read-write", "Read sharing and membership rules"], ["access", "store", "database-read-write", "Read allowed blocks"]]],
    ],
  },
  {
    id: "figma", name: "Figma", category: "Team collaboration",
    summary: "Follow a design file as collaborators join, edit objects, share presence, and reopen stored document state.",
    tradeoff: "Preview edits immediately on each client, then reconcile shared document state on the server. Presence can tolerate loss more easily than a saved edit.",
    evidence: "Figma Engineering describes the multiplayer protocol and its reliability work. This canvas simplifies the file access and persistence boundaries.",
    sources: [["Figma Engineering · How multiplayer works", "https://www.figma.com/blog/how-figmas-multiplayer-technology-works/"], ["Figma Engineering · Multiplayer reliability", "https://www.figma.com/blog/making-multiplayer-more-reliable/"]],
    columns: [
      [["editor", "frontend-app", "Design editor"], ["viewer", "frontend-app", "Collaborator"]],
      [["api", "api-gateway", "File API"], ["socket", "websocket-gateway", "Multiplayer connection"]],
      [["access", "policy-engine", "File access"], ["session", "backend-service", "Document session"], ["presence", "cache", "Presence state"]],
      [["files", "relational-database", "File records"], ["snapshot", "object-storage", "Saved document state"]],
    ],
    features: [
      ["Open a design file", "The editor looks up the file and confirms access before joining the document session.", "The user receives a view or edit session for the file.", [["editor", "api", "http-rest", "Open the design file"], ["api", "access", "control-plane", "Check view or edit permission"], ["access", "files", "database-read-write", "Read file identity and grants"], ["access", "session", "control-plane", "Permit the document session"]]],
      ["Edit together", "A client sends a property change and the document session orders it with changes from other collaborators.", "Connected collaborators receive the accepted change.", [["editor", "socket", "websocket", "Send the changed object property"], ["socket", "session", "websocket", "Apply the shared document edit"], ["session", "viewer", "websocket", "Show the accepted edit"]]],
      ["See other cursors", "The live session maintains short-lived cursor or selection data for connected users.", "A collaborator sees where teammates are working.", [["editor", "socket", "websocket", "Send cursor and selection state"], ["socket", "presence", "cache", "Keep the latest presence state"], ["presence", "viewer", "websocket", "Show active collaborators"]]],
      ["Save and recover document state", "The session persists document state so an editor can reload it and rejoin.", "Reopening a file restores its saved design state and live editing can resume.", [["session", "snapshot", "object-transfer", "Persist document state"], ["editor", "api", "http-rest", "Reopen a saved file"], ["api", "snapshot", "object-transfer", "Read the saved document"]]],
    ],
  },
  {
    id: "zoom", name: "Zoom", category: "Team collaboration",
    summary: "See how scheduling and joining connect to live media, participant events, and cloud recordings.",
    tradeoff: "The control plane can make durable permission decisions while the media path prioritizes low delay. Recording runs independently to keep meeting media responsive.",
    evidence: "Zoom’s public meeting APIs, event docs, and recording guidance support these workflows. The media routing and service topology are a reference model.",
    sources: [["Zoom Developers · Meetings API", "https://developers.zoom.us/docs/api/meetings/"], ["Zoom Developers · Meeting webhooks", "https://developers.zoom.us/docs/api/meetings/events/"], ["Zoom Developers · Cloud recording", "https://godevelopers.zoom.us/docs/build/cloud-recording/"]],
    columns: [
      [["host", "desktop-app", "Host client"], ["guest", "desktop-app", "Participant client"]],
      [["api", "api-gateway", "Meetings API"], ["media", "backend-service", "Media relay"]],
      [["session", "backend-service", "Meeting control"], ["events", "event-router", "Meeting events"], ["recorder", "background-worker", "Recording processor"]],
      [["meeting", "relational-database", "Meeting schedule and access"], ["hook", "external-client", "Event subscriber"], ["recording", "object-storage", "Cloud recordings"]],
    ],
    features: [
      ["Schedule and join", "The host creates a meeting. When someone joins, the meeting service uses its saved access settings to decide whether to admit them.", "An admitted user gets access to a meeting session.", [["host", "api", "http-rest", "Create the meeting"], ["guest", "api", "http-rest", "Join with the meeting ID"], ["api", "session", "http-rest", "Apply meeting access rules"], ["session", "meeting", "database-read-write", "Read or save meeting details"]]],
      ["Exchange live media", "Clients send audio, video, and shared content into the media path for other participants to receive.", "Participants can see and hear media as the meeting runs.", [["host", "media", "control-plane", "Route host audio and video"], ["guest", "media", "control-plane", "Route participant media"], ["media", "guest", "control-plane", "Deliver selected media tracks"]]],
      ["Send meeting events", "Meeting control reports events such as join, leave, or end to subscribers configured to receive them.", "An authorized integration can react to changes in meeting state.", [["session", "events", "pub-sub", "Publish a meeting event"], ["events", "hook", "http-rest", "Send a subscribed webhook"]]],
      ["Produce a cloud recording", "When recording is enabled, the recording path receives meeting media and creates a replayable artifact.", "The authorized account can access the processed recording.", [["media", "recorder", "async-message", "Deliver media for an enabled recording"], ["recorder", "recording", "object-transfer", "Store the processed recording"], ["recorder", "events", "pub-sub", "Announce that the recording is ready"]]],
    ],
  },
  {
    id: "linear", name: "Linear", category: "Team collaboration",
    summary: "Trace issue edits, incremental sync, intake triage, and cycle planning in a software team’s workspace.",
    tradeoff: "Immediate local editing feels fast. A reliable change cursor and server-side rules are still needed so clients can recover after an interruption.",
    evidence: "Linear Engineering describes its sync engine and delta read path. Linear Docs describe issues, triage, and cycles.",
    sources: [["Linear Engineering · Scaling sync", "https://linear.app/now/scaling-the-linear-sync-engine"], ["Linear Engineering · Delta sync read path", "https://linear.app/now/rebuilding-delta-sync-read-path"], ["Linear Docs · Triage", "https://linear.app/docs/triage"], ["Linear Docs · Cycles", "https://linear.app/docs/use-cycles"]],
    columns: [
      [["app", "frontend-app", "Linear client"], ["source", "external-client", "Issue intake integration"]],
      [["local", "cache", "Local workspace data"], ["api", "api-gateway", "Workspace API"]],
      [["issues", "backend-service", "Issue mutations"], ["sync", "backend-service", "Delta sync"], ["triage", "workflow-engine", "Triage"], ["cycles", "batch-scheduler", "Cycles"]],
      [["store", "relational-database", "Issue records"], ["changes", "event-stream", "Workspace changes"]],
    ],
    features: [
      ["Change an issue", "The client reflects the edit quickly and submits a mutation to save the authoritative issue state.", "The change becomes part of the team’s shared issue history.", [["app", "local", "cache", "Apply the local edit"], ["local", "api", "http-rest", "Submit the issue mutation"], ["api", "issues", "http-rest", "Validate the edit"], ["issues", "store", "database-read-write", "Save issue fields"], ["issues", "changes", "event-stream", "Record the committed change"]]],
      ["Catch up with workspace changes", "The client asks for updates after its last known position instead of downloading the whole workspace again.", "The local workspace catches up and can resume from a newer position.", [["app", "api", "http-rest", "Request recent updates"], ["api", "sync", "http-rest", "Find changes since the cursor"], ["sync", "changes", "database-read-write", "Read the missing updates"]]],
      ["Triage incoming work", "A new request enters a team’s intake so someone can accept, redirect, or merge it.", "The request is turned into actionable work or given a different disposition.", [["source", "api", "http-rest", "Send an incoming issue"], ["api", "triage", "http-rest", "Add it to the team’s triage queue"], ["triage", "store", "database-read-write", "Record the triage outcome"]]],
      ["Plan a cycle", "Issues are grouped in a work period with a start and end date. Cycle views use those assignments to show progress.", "The team sees the current cycle and its assigned work.", [["app", "api", "http-rest", "Assign an issue to a cycle"], ["api", "cycles", "http-rest", "Resolve the team’s cycle"], ["cycles", "store", "database-read-write", "Save cycle membership"]]],
    ],
  },
  {
    id: "jira", name: "Jira", category: "Team collaboration",
    summary: "Follow issue creation, workflow transitions, board reads, and automation in a shared project.",
    tradeoff: "Transition checks keep issue state consistent. Project boards can use indexed copies as long as they tolerate a short gap after a change.",
    evidence: "Atlassian’s Jira Cloud REST and webhook documentation describe workflow and issue events. Internal services are represented at a conceptual level.",
    sources: [["Atlassian · Jira workflow API", "https://developer.atlassian.com/cloud/jira/platform/rest/v2/api-group-workflows/"], ["Atlassian · Jira webhooks", "https://developer.atlassian.com/cloud/jira/platform/webhooks/"]],
    columns: [
      [["user", "browser", "Project member"], ["app", "external-client", "Integration endpoint"]],
      [["api", "api-gateway", "Jira project API"]],
      [["issues", "backend-service", "Issue records service"], ["workflow", "workflow-engine", "Workflow transitions"], ["search", "retrieval-service", "Board and issue search"], ["automation", "webhook-dispatcher", "Event automation"]],
      [["store", "relational-database", "Project issue store"], ["rules", "relational-database", "Workflow rules"], ["index", "search-index", "Issue index"], ["events", "event-stream", "Issue events"]],
    ],
    features: [
      ["Create an issue", "The project checks required fields and creates an issue using the project’s defaults.", "The team can refer to the issue by its project key.", [["user", "api", "http-rest", "Create an issue"], ["api", "issues", "http-rest", "Validate fields and project access"], ["issues", "store", "database-read-write", "Save the new issue"], ["issues", "events", "event-stream", "Publish the issue change"]]],
      ["Move an issue through a workflow", "A requested transition must be allowed for the issue’s current status and project rules.", "The issue moves to the new status if the checks pass.", [["user", "api", "http-rest", "Request a status change"], ["api", "workflow", "http-rest", "Check the transition"], ["workflow", "rules", "database-read-write", "Read transition conditions"], ["workflow", "issues", "http-rest", "Apply the new issue status"]]],
      ["Build a board view", "The board uses project filters and issue status to choose the cards shown in its columns.", "The team gets a filtered view of work by status.", [["events", "index", "event-stream", "Refresh the indexed issue"], ["user", "api", "http-rest", "Open a project board"], ["api", "search", "http-rest", "Apply the board filter"], ["search", "index", "database-read-write", "Return matching issues"]]],
      ["Notify a connected app", "An issue change or transition can trigger a configured webhook after the update.", "A connected system can react without polling Jira.", [["events", "automation", "pub-sub", "Match the issue event to a rule"], ["automation", "app", "http-rest", "Send the configured webhook"]]],
    ],
  },
] satisfies readonly CaseStudy[];
