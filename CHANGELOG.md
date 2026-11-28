# Changelog

## Unreleased

### P0 — production configuration gate

- Branch: `fix/p0-production-config`. Live production had no Supabase or
  signing secrets, so guest generation, review, sign-in and save all returned 503.
- `npm run config:check` fails Netlify production builds that are missing required
  variables; `src/instrumentation.ts` logs them at startup; `GET /api/health`
  reports capability readiness without naming variables.
- Configuration 503s now show friendly copy (`code: "service_unavailable"`) and
  log the operator detail server-side; `/start` points to templates and blank canvas.
- Guests without a Supabase session are no longer rejected as an auth outage.
- CI also runs on pushes to `main`. Required variables:
  [Netlify environment](docs/NETLIFY-ENVIRONMENT.md).

### Day 16 — local persistence and interruption verification (8 November 2026)

- Fix semantic snapshot saves failing on ambiguous SQL columns and shared links
  reading a cleared legacy payload; retain existing authorization and artifacts.
- Add real local scenario/version/share tests and browser interruption/stale-flow
  checks. Correct unstable migration mocks and mobile recovery/sign-in fixtures.
- 173 SQL assertions, nine scenario persistence assertions, 240 unit tests and
  18 focused desktop/mobile browser checks passed; production remained untouched.
- [Verification and remaining gates](docs/DAY-16-LOCAL-DATABASE-VERIFICATION.md).

### Day 16 / G03 — versioned scenario and playback core

- Issue #37, branch `feat/g03-scenario-playback-core`, based on G02 `e845b35`.
- Optional versioned semantic scenarios survive existing compilation, snapshots
  and recovery. Exact flow bindings invalidate stale playback without discarding
  saved definitions. Pattern-based proposals and playback require no AI calls.
- Added explicit save/picker UI, deterministic playback controls, finite pulse,
  reduced motion, read-only guards, interruption cleanup and viewport restoration.
- Verified locally: 240 tests, 41 Chromium passes (one skip), focused desktop/mobile
  light/dark playback checks, lint, typecheck and release scan. No push or merge.
- P01 remains separate on `feat/p01-presentation-objects` at `7592788`.
  Hosted/dependency integration and acceptance gaps remain; Day 16 is not released.
  [Progress and limits](docs/DAY-16-G03-SCENARIO-CORE.md).

### Day 15 / G02 — read-only Explore

- Branch: `feat/g02-explore-route-search`, stacked on G01; not merged or deployed.
- Local architecture/requirement/evidence search (Ctrl/Cmd+K), inspection,
  directional highlights and bounded route probes reuse G01 without AI calls.
- Block mutations in Explore; fix a header resize/save feedback loop.
- Checks: 220 unit tests, 39 Chromium passes (one mobile-only skip), lint,
  typecheck and production build. [Day 15 G02](docs/DAY-15-G02-EXPLORE.md).
- RS02/Jev is separate; Day 15 is not release-complete.

### Day 14 / G01 — dependency review (9 November 2026)

- Rechecked graph algorithms, schema limits and G02/G03 consumers; no blocking
  finding. Fresh lint, typecheck, 211 tests and Webpack build passed.
- Prepare a separate G01 PR to main; G02/G03 remain dependent review units.
  Merge and hosted release are not authorized by this review.

### Day 14 / G01 — deterministic graph engine

- Branch: `feat/g01-deterministic-graph`; locally verified, pending merge.
- Add ID-only directed traversal, stable shortest paths, bounded all-path
  search, cyclic groups, orphans, weak components and explicit-dependency impact
  over existing Architecture IR. No AI calls or persisted schema changes.
- Checks: 211 unit tests (19 new), lint, typecheck and production build passed.
- RS01 remains pending A01 PR #33; Day 14 is not complete.
- Details: [Day 14 G01 progress](docs/DAY-14-G01-GRAPH-ENGINE.md).

### Day 13 / F03 — bounded freehand preview

- Branch: `feat/f03-freehand-buffering`; merged through PR #32 (`c21625c`).
  Hosted deployment is not verified; image-heavy profiling remains open.
- Buffer up to 2,048 points outside editor state and update only an SVG preview
  per animation frame; pointer release creates one undoable stroke.
- Tests: 192 unit tests, 37 Chromium checks, lint, typecheck and Webpack build
  passed. See [freehand progress](docs/DAY-13-F03-FREEHAND.md) for limits.

### Day 13 / F03 — inspector edit transactions

- Branch: `feat/f03-inspector-transactions`; included in merged PR #32 (`c21625c`).
- Node and connector text fields buffer typing and commit once on blur/Enter;
  Escape cancels, textarea Enter remains a newline, and IME/read-only guards apply.
- Existing validation, undo/redo and browser recovery paths are reused.
- Checks: lint, TypeScript, 188 unit tests, production build and 37 Chromium
  tests passed (one mobile-only skip). Freehand work is also merged through
  PR #32; image-heavy profiling and A01 remain open.
- Details: [Day 13 progress](docs/DAY-13-F03-INSPECTOR-TRANSACTIONS.md).

### Day 12 / F02 — manual-placement preservation

- Follow-up: reserve canvas space for side panels and refit after panel/window
  size changes without moving nodes. Keep toolbar action names accessible at
  tablet widths. Added desktop/tablet light/dark acceptance coverage.

- Branch: `feat/f02-layout-readability`; merged through PR #27 (`9427bc5`).
  Broader F02 readability work remains in progress.
- Auto-layout preserves manually moved components, avoids large obstacles,
  and rejects stale results. Presentation snapshots retain manual placement.
- Keyboard movement now persists through the shared undo/save path; history
  updates avoid duplicate entries during state-updater replay.
- Verification and remaining scope: [F02 progress](docs/DAY-12-F02-LAYOUT.md).


### Selection and semantic connections

#### Day 12 — Amended frontend sequence

- Status: Merged through PR #23 (`b5c0084`)
- Branch: `feat/day12-selection-connections`
- User impact: Makes multi-selection visible and semantic connection creation
  discoverable through source/target clicks, compatibility feedback, preview,
  cancellation, and undo.
- Automatic checks: See `docs/DAY-12-SELECTION-CONNECTIONS.md`.
- Production verification: Not deployed or staging-tested.

### Predictable canvas interactions

#### Day 11 · F01 — Canvas interaction states and feedback

- Status: Merged into `main` through PR #21; CI and post-merge verification passed
- Branch: `feat/f01-canvas-interaction-states`
- User impact: Keeps selection, pan, placement, connection, text, drawing, and
  eraser behavior mutually consistent with cursor, hints, Escape, and input
  focus.
- Automatic checks: See `docs/DAY-11-CANVAS-INTERACTION-STATES.md`.
- Production verification: Not deployed or staging-tested.

### Controlled AI execution

#### Day 10 · B08 — Complete generation workflow

- Status: Merged; application, browser, and database CI verified
- Branch: `feat/b08-complete-generation-workflow`
- User impact: Connects durable generation stages to real progress, cancel/retry,
  explainable first-result review, and save/reload after explicit user inspection.
- Automatic checks: See `docs/DAY-10-COMPLETE-GENERATION-WORKFLOW.md`.
- Production verification: Worker remains disabled; hosted load is not claimed.

#### Day 09 · O01 — Shared limits and concurrency

- Status: Merged; application, browser, and database CI verified
- Branch: `feat/o01-shared-limits-concurrency`
- User impact: Adds signed guest identity, atomic shared request windows,
  bounded queue admission, and provider concurrency/cost leases across instances.
- Automatic checks: See `docs/DAY-09-SHARED-ADMISSION-CONTROL.md`.
- Production verification: Multi-instance load remains an O03 release gate.

#### Day 08 · B07 — Resumable generation jobs

- Status: Merged; application and database CI verified
- Branch: `feat/b07-resumable-generation-jobs`
- User impact: Persists bounded generation stages so interruption, cancellation,
  retry, and duplicate delivery cannot discard valid checkpoints or publish a
  stale result.
- Automatic checks: See `docs/DAY-08-RESUMABLE-GENERATION-JOBS.md`.
- Production verification: Worker remains disabled.

#### Day 07 · B06 — Controlled AI gateway

- Status: Merged; application and CI verified
- Branch: `feat/b06-controlled-ai-gateway`
- User impact: Routes synthesis, change planning, review, documentation,
  requirement extraction, and explanation through one validated, cancellable,
  usage-aware boundary.
- Automatic checks: See `docs/DAY-07-CONTROLLED-AI-GATEWAY.md`.
- Production verification: Not claimed.

### Architecture intelligence patterns

#### Day 06 · B05 — Rules and reusable patterns

- Status: Merged; application and CI verified
- Branch: `feat/b05-rule-pattern-registries`
- User impact: Adds 12 versioned architecture patterns and eight explainable,
  proposal-only rules while keeping explicit user constraints authoritative.
- Automatic checks: See `docs/DAY-06-RULE-PATTERN-REGISTRIES.md`.
- Production verification: Not claimed.

### Architecture intelligence context

#### Day 05 · B04 — Context Compiler and budgets

- Status: Merged; application and CI verified
- Branch: `feat/b04-context-compiler`
- User impact: Produces task-specific, source-aware context within configurable
  budgets and fails explicitly when mandatory constraints cannot fit.
- Automatic checks: See `docs/DAY-05-CONTEXT-COMPILER.md`.
- Production verification: Not claimed.

### Architecture intelligence persistence

#### Day 04 · B03 — Persisted evidence and requirements

- Status: Merged; application and database CI verified
- Branch: `feat/b03-persist-traceability`
- User impact: Carries evidence, requirements, and semantic references through
  recovery, saving, migration, history, restore, and readback.
- Automatic checks: See `docs/DAY-04-PERSISTED-TRACEABILITY.md`.
- Production verification: Not claimed.

### Architecture intelligence contracts

#### Day 03 · B02 — Evidence IR and Requirement IR

- Status: Implemented and verified locally
- Branch: `feat/b02-evidence-requirement-ir`
- User impact: Establishes traceable user facts, explicit unknowns, bounded
  confidence, conflict records, and scoped verification before these records
  are attached to saved architecture versions.
- Automatic checks: See `docs/DAY-03-EVIDENCE-REQUIREMENT-IR.md`.
- Production verification: Not claimed.

### Architecture input

#### Day 02 · B01 — Structured descriptions and context

- Status: Implemented and verified locally
- Branch: `feat/b01-structured-input`
- User impact: Accepts descriptions through 3,000 characters, keeps cloud,
  stack, scale, tenancy, and sensitivity separate, preserves input on errors,
  and identifies the failing stage or field.
- Automatic checks: See `docs/DAY-02-STRUCTURED-INPUT.md`.
- Production verification: Not claimed.

### Internal verification

#### Day 01 · B00 — Current implementation baseline

- Status: Verified locally
- Branch: `chore/b00-baseline-verification`
- User availability: Internal quality work
- User impact: Protects working recovery, persistence and canvas behavior
  while later architecture-intelligence features are developed.
- Automatic checks: See `docs/DAY-01-BASELINE-VERIFICATION.md`.
- Production verification: Not claimed.
