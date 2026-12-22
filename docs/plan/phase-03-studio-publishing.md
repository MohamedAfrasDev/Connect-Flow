# Phase M3: Studio and Publishing

**Weeks:** 5 to 6 (cumulative 14 to 18) · **Spec:** §02 (studio), §03 (MG-01 to MG-04, MG-11, MG-12), §07 (frontend), §08 (API), §19 (auth, roles), §25 (M3 row and gates) · **Back to:** [master plan](README.md)

## 1. Goal and exit criteria

A real product experience in the browser: sign in, pick an organization, author a typed workflow on a canvas with an expression editor and live diagnostics, publish an immutable version, and run it. Authorization is enforced on every route and cross-tenant access is provably denied.

**Exit (spec):** author, publish and run a workflow from the browser.

Also measured here: the first real numbers for the frontend design targets table in §07 (100-node graph).

## 2. Scope in

Cognito sign-in and token verification, organizations, membership, invites, RBAC (five roles), workflow library, the full studio (canvas, node library, inspector, validation, draft lifecycle, expression editor, history, layout, version diff), publish and version history UI, run dialog, import and export, audit records and audit view, frontend performance harness.

## 3. Scope out

Credentials and real connectors (M4; the inspector shows the credential selector disabled), approvals and scheduled triggers (M4), live execution overlay and explorer (M5), native runtime option (M6, hidden in the UI), collaboration (M10).

## 4. Entry criteria

- M2 exit: draft, validate, publish, start APIs work against AWS.
- `compiler` and `expressions` run in a browser worker (verified in M1).
- **Decision D-6** (start of M3): command-pattern store with undo on Zustand. Record ADR-023.

## 5. Work packages

### WP3.1 Identity, tenancy and RBAC (MG-01, MG-12, §19)

| Task                                                                                                                                                                                                                          | Detail                                                                                       | Acceptance |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------- |
| M3-01 Cognito integration in Studio: sign up, sign in, sign out, password reset, token refresh; tokens held in memory + httpOnly cookie via a Next.js route handler session (no tokens in localStorage)                       | e2e sign-in flow                                                                             |
| M3-02 API token verification middleware: verify JWT signature (JWKS cache), issuer, audience, expiry; resolve user from the Cognito subject                                                                                   | Tests with expired, wrong-audience, tampered tokens                                          |
| M3-03 Organization model: `ORG#id / META`, `MEMBER#userId`, membership GSI by Cognito subject; create organization (creator becomes Owner), list my organizations, switch organization (URL-scoped `/orgs/[orgId]`)           | Contract tests                                                                               |
| M3-04 **Server-side membership check on every procedure** (never trust the org ID from the client): middleware loads membership per request (short cache keyed by subject+org, invalidated on change)                         | Test: removed member is denied immediately after cache TTL; document TTL                     |
| M3-05 Roles: Owner, Admin, Developer, Operator, Viewer with a permission matrix as a typed constant (`permissions.ts`), checked by `requirePermission('workflow.publish')` middleware; matrix rendered into docs              | Table-driven test: every procedure x every role                                              |
| M3-06 Invites: create invite (email + role), token stored hashed with expiry, accept flow; email sending via SES in the sandbox or a copyable link in dev                                                                     | Invite lifecycle tests; expired and reused token rejected                                    |
| M3-07 Member management UI (Owner/Admin): list, change role, remove                                                                                                                                                           | e2e                                                                                          |
| M3-08 **Cross-tenant denial suite**: for every tRPC procedure and plain route, call with a valid user from org B against org A resources (by guessed IDs); expect NOT_FOUND or FORBIDDEN with no information leakage          | Generated from the router definition so new procedures are covered automatically; runs in CI |
| M3-09 Remove the dev auth stub from M2 outside local                                                                                                                                                                          | CI guard                                                                                     |
| M3-10 **Audit records** (MG-12): `AUDIT#ts#id` items for sensitive changes: membership, role, publish, republish, archive, import, run start by user; append-only; query by org with cursor; audit viewer for Admin and Owner | Tests that each listed action writes a record                                                |

### WP3.2 Workflow library (MG-02)

| Task                                                                                                                                                                                                         | Acceptance       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| M3-20 Create, rename, search (name prefix on a sort-key + client filter within a bounded page, document the limit), duplicate (copy of the latest draft as a new workflow), archive and restore (soft state) | API + UI tests   |
| M3-21 Library page: table with status chip (draft, published version n, archived), last run, owner; keyboard accessible                                                                                      | Playwright + axe |
| M3-22 Archived workflows cannot be started by triggers; webhooks to archived workflows return a clear status                                                                                                 | Test             |

### WP3.3 Studio shell and layout (§07)

| Task                                                                                                                                                                                                                                                                                                                                                                            | Acceptance                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| M3-30 Layout: top bar (workflow name, version, runtime, validate, run, publish), left node library, centre canvas, right inspector, bottom panel (problems, execution timeline placeholder, logs, variables, traces tabs) with resizable panes persisted per user                                                                                                               | Layout test; panes collapsible by keyboard                                                  |
| M3-31 **Isolated state stores** (§07 state interaction table): `graphStore` (editable workflow, mutated only by the command engine), `uiStore` (selection, viewport, panels), TanStack Query for confirmed server state, command history inside the engine, validation results keyed by revision, a placeholder read-only `executionStore` for M5, IndexedDB for local recovery | Lint rule or runtime guard: only the command engine may call graph store setters; unit test |
| M3-32 Selective subscriptions via stable selectors; node components memoized; no whole-canvas re-render on a single node change                                                                                                                                                                                                                                                 | Render-count test (React Profiler harness)                                                  |

### WP3.4 Canvas (ST-01, ST-04)

| Task                                                                                                                                                                                                                                                                   | Detail                                          | Acceptance |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---------- |
| M3-40 XYFlow integration: pan, zoom, select, drag, connect, delete, reposition, grid snap                                                                                                                                                                              | Interaction tests                               |
| M3-41 Custom node and port components with type badges; port colors by JSON type; `unknown` visibly distinct                                                                                                                                                           | Visual snapshot tests                           |
| M3-42 **Container nodes** (parallel, choice, map) as parent nodes with named region sub-flows (branches, cases, body); child nodes carry `parentId` and `region`; container resize to fit; dropping a node into a region sets its region                               | Tests: drag in and out; region entry/exit rules |
| M3-43 Connection rules in the UI mirroring the compiler: reject known-to-known type mismatches with an inline diagnostic; allow `unknown` with a warning badge; reject cross-region edges with `E-STRUCT-001` message and a hint (advisory; compiler is authoritative) | Tests per rule                                  |
| M3-44 Multi-trigger rule: one entry trigger per workflow enforced in the UI                                                                                                                                                                                            | Test                                            |

### WP3.5 Node library and inspector (ST-02, ST-03)

| Task                                                                                                                                                                                                                                                                        | Detail                            | Acceptance |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ---------- |
| M3-50 Node library panel: categories (triggers, actions, logic, data, integrations, control flow, timing, human), search, drag to insert, keyboard insert; items come from the **connector manifest registry** (static bundle from `connector-sdk` in M3, API-driven in M4) | Search tests                      |
| M3-51 Schema-driven inspector: render forms from each kind's config JSON Schema (supported subset only) with required markers, enums, arrays, nested objects; per-field expression toggle                                                                                   | Form tests over every node kind   |
| M3-52 Input mapping editor: for each input property of the connector's `inputSchema`, a literal or an expression, with port type shown                                                                                                                                      | Tests                             |
| M3-53 Retry policy and timeout controls (only for effect types that allow retry; non-idempotent shows "no automatic retry" explanation), declared output schema editor with **infer from pasted sample JSON**                                                               | Inference unit tests              |
| M3-54 Credential reference selector (disabled placeholder with tooltip until M4)                                                                                                                                                                                            | Present                           |
| M3-55 Trigger configuration panels (manual, webhook with generated public ID and secret shown once; schedule disabled until M4)                                                                                                                                             | Webhook secret never re-displayed |

### WP3.6 Draft lifecycle, validation, history (ST-05, ST-06, ST-08)

| Task                                                                                                                                                                                                                                                                     | Detail                                                                                    | Acceptance |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ---------- |
| M3-60 **Command engine**: intents as objects (`AddNode`, `MoveNode`, `Connect`, `UpdateConfig`, `DeleteSelection`, `Paste`, `ApplyLayout`...), each with `apply` and `invert`; transactions group multi-node commands; undo/redo stacks; only mutator of the graph store | Property test: apply then undo returns the original document for random command sequences |
| M3-61 Copy, paste (with ID remapping and region preservation), multi-select, duplicate, group delete                                                                                                                                                                     | Tests incl. pasted edge remapping                                                         |
| M3-62 **Autosave** (debounced) sending `expectedRevision`; API returns 409 on stale; UI shows a conflict dialog offering **merge** (non-overlapping node changes applied via the semantic diff) or **reload**; never silently overwrites                                 | Playwright with a second session editing                                                  |
| M3-63 **IndexedDB snapshots** keyed by workflow ID and revision, written on each committed command batch; on load, if a newer local snapshot exists offer an explicit **restore**; discard after a successful server save                                                | Forced-refresh test: no committed command lost (design target)                            |
| M3-64 **Validation Web Worker**: runs compiler stages 1 to 5 incrementally for the current revision, returns diagnostics tagged with the revision, stale results discarded, in-flight jobs cancelled when a newer edit arrives                                           | Test with rapid edits                                                                     |
| M3-65 Problems panel: grouped errors and warnings with click-to-focus on the node/port/edge, quick hints; publish disabled while errors exist, warnings allowed                                                                                                          | e2e                                                                                       |
| M3-66 Server `workflow.validate` as the authoritative check at publish (frontend validation is advisory)                                                                                                                                                                 | Test: tampered client doc rejected                                                        |

### WP3.7 Expression editor (ST-07)

| Task                                                                                                                                                                                                                                         | Detail                                | Acceptance |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ---------- |
| M3-70 Monaco integration (lazy loaded, own chunk), custom language definition for `{{ ... }}` with tokenizer reuse from `expressions`                                                                                                        | Bundle budget documented              |
| M3-71 Diagnostics from the parser/validator as markers with spans                                                                                                                                                                            | Marker tests                          |
| M3-72 Autocomplete from **declared schemas** or the **last execution's stored output** (fetched through an authorized artifact read once M5 exists; in M3 from declared schema and the pinned sample); function signatures and docs on hover | Completion P95 target 100 ms measured |
| M3-73 Typed preview: evaluate against sample context in a worker with limits; show type and value; errors shown inline                                                                                                                       | Preview tests                         |
| M3-74 Safe evaluation: worker has no network access, limits enforced, results truncated for display                                                                                                                                          | Test with a hostile expression        |

### WP3.8 Layout, accessibility (ST-09)

| Task                                                                                                                                                                                                                                      | Acceptance                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| M3-80 ELK.js layout **per region** in a worker (stale jobs cancelled), keep container sizes consistent, "auto layout" command is undoable                                                                                                 | Layout determinism test                                                                                   |
| M3-81 Minimap, fit view, zoom controls, zoom to selection                                                                                                                                                                                 | Present                                                                                                   |
| M3-82 **Keyboard navigation and screen reader alternative for every canvas action**: focus nodes with arrows, add/connect/delete through a command palette and an outline (tree) view of the workflow, announcements via ARIA live region | Documented table "canvas action to keyboard/SR equivalent"; axe run; a manual screen reader pass recorded |

### WP3.9 Publish, versions, run (MG-03, MG-04, MG-05)

| Task                                                                                                                                                                                                                                                                          | Detail                                                                                                          | Acceptance |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------- |
| M3-90 Publish dialog: shows validation summary, runtime selection (Step Functions default; native shown disabled with "experimental, available after M6"), change summary vs the previous version (semantic diff), confirm; starts the async operation                        | e2e                                                                                                             |
| M3-91 Operation progress UI: compile, deploy, verify, active; failure report with diagnostics or deployment error; retry action                                                                                                                                               | Test with injected failure                                                                                      |
| M3-92 **Version history**: list immutable versions with graph hash, compiler version, connector versions, runtime, deployment status; open a version read-only on the canvas; **republish a prior version as a new release** (creates a new version number from an old graph) | e2e                                                                                                             |
| M3-93 **Version diff view** (ST-11): node, config and edge changes, semantic changes separated from layout-only changes, highlight on canvas                                                                                                                                  | Golden diffs from M1                                                                                            |
| M3-94 Run dialog (MG-05): choose a **published** version (never a draft), edit JSON input with schema validation, idempotency key (generated, editable), start, link to the run                                                                                               | The editor can never execute an unsaved or mutable draft (§02): test that the run button is disabled for drafts |
| M3-95 Minimal run page reuse from M2 (full explorer in M5)                                                                                                                                                                                                                    | Link works                                                                                                      |

### WP3.10 Import and export (MG-11)

| Task                                                                                                                          | Acceptance                                          |
| ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| M3-100 Export portable graph JSON (versioned, no secret values, credential references replaced by symbolic names)             | Test: exported file contains no credential material |
| M3-101 Import: parse, schema-validate, **revalidate with the compiler**, remap IDs, report diagnostics, create as a new draft | Hostile import corpus                               |

### WP3.11 Frontend performance harness (§07 targets)

| Task                                                                                                                                                                                                                                                                                                             | Acceptance                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| M3-110 Generate 100-node (and 500-node) graphs from `testkit`; Playwright + Performance API scripts measuring: pan/zoom/drag frame time (median, P95), incremental validation after an edit (P95), autocomplete latency (P95), heap after 30 minutes of scripted editing, autosave recovery after forced refresh | Results table filled in the "Measured" column of §07 in `docs/evidence/m3-frontend-perf.md` |
| M3-111 Fix regressions found (memoization, selector granularity, worker chunking) until the design targets hold or document the miss honestly                                                                                                                                                                    | Evidence note states pass/miss per target                                                   |

## 6. Interfaces and contracts frozen

Permission matrix, tRPC router surface for identity, workflows, versions, executions (start/get/list), operations, audit; the command engine intent catalogue (additive afterward), the draft snapshot format in IndexedDB, the import/export JSON format, the audit record shape.

## 7. Security gates (§25 M3)

- Authorization on every route; tenant scope from the server-side membership, never from client input.
- RBAC and cross-tenant denial tests generated for all procedures.
- Cognito token verification (signature, issuer, audience, expiry).
- No tokens in browser storage accessible to scripts; CSP and security headers configured for the Studio; webhook secret shown once.
- Invite tokens hashed; import treated as untrusted input.

## 8. Tests and evidence

| Evidence                                                                                                        | Where                                  |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Playwright: sign up, create org, author a workflow with a choice and a parallel block, publish, run, see status | `apps/studio/e2e`                      |
| Cross-tenant denial suite (generated)                                                                           | `apps/api/test/tenancy`                |
| Permission matrix test                                                                                          | `apps/api/test/rbac`                   |
| Command engine property test (apply/undo)                                                                       | `apps/studio` unit tests               |
| Frontend performance results (100 nodes; 500 nodes recorded as stretch)                                         | `docs/evidence/m3-frontend-perf.md`    |
| Accessibility audit (axe + manual screen reader notes)                                                          | `docs/evidence/m3-a11y.md`             |
| Demo clip of authoring to run                                                                                   | `docs/evidence/m3-demo.mp4` (optional) |

## 9. ADRs

ADR-023 (Studio state: command-pattern store), ADR-015 (tenant isolation confirmed), a new ADR for session handling and cookie strategy, and one for Monaco bundle strategy if needed.

## 10. Risks and cut options

| Risk                                                                  | Mitigation                                                                                                          |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Canvas container behaviour (nested regions) is the hardest UI problem | Build containers first (M3-42) before inspector polish; keep a reduced fallback: containers with fixed-size regions |
| Largest phase (5 to 6 weeks)                                          | Order: auth and tenancy, canvas, inspector, draft lifecycle, publish, then expression editor and layout polish      |
| 100-node performance targets missed                                   | Measure early (M3-110 harness in week 2) rather than at the end                                                     |
| Merge on conflict is complex                                          | Ship "reload or overwrite-with-confirmation" first; add the semantic merge only if time allows (cut option)         |

Cut options: ST-08 copy/paste (keep undo/redo), ST-09 minimap and keyboard polish, the semantic merge, MG-11 import (keep export), the invite email path (use copyable links).

## 11. Deliverables checklist

- [ ] Sign-in, organizations, invites, RBAC, audit
- [ ] Workflow library
- [ ] Canvas with containers, typed ports, rules
- [ ] Node library, inspector, expression editor, problems panel
- [ ] Command engine with undo/redo, autosave, conflict handling, IndexedDB recovery
- [ ] Layout, minimap, accessibility alternatives
- [ ] Publish, operation progress, version history, republish, diff
- [ ] Run dialog for published versions only
- [ ] Import and export
- [ ] Frontend performance results
- [ ] Tag `m3`
