# Workflow Orchestration Platform: Engineering Specification v1.3 (with amendments A1, A2)

Dec 19, 2026 · @Afras

**Version 1.3 (frozen, with amendment A1) / Proposed architecture / 19 December 2026**

## Purpose and binding design choices

This specification defines a flagship engineering portfolio project: a visual workflow platform built with Next.js, tRPC and serverless AWS, whose central challenge is a typed visual programming language with a managed execution backend (AWS Step Functions Standard, the default) and an experimental custom durable distributed runtime. It describes target behavior and acceptance criteria. It is not an implemented or benchmarked system.

**Binding design choices**

- AWS-first, single region, usage-based compute. No required always-running server, NAT gateway, Redis cluster or database instance.
- One runtime owns progression of each run. A shared compiler, expression evaluator, connector SDK and execution explorer serve both runtimes.
- Local development and bring-your-own-cloud (BYOC) are first-class deployment modes. Public demonstration access is constrained by quotas.
- Published workflow versions, compiled plans and connector implementations are immutable.
- Delivery is at-least-once. Correctness comes from idempotency, revision checks and reconciliation, never from exactly-once claims.
- Step Functions is the default backend and is built first. The native runtime is a bounded, opt-in engineering experiment built after the platform works end to end (ADR-004 superseded; ADR-017 to ADR-020).

**Reading guide**

Use the feature catalogue (sections 02 to 04) to plan scope, the runtime and data sections (09 to 18) to design contracts, and the final sections to implement, test and publish. Priority labels: **Core** is required for the first runnable release, **Flagship** is required for the intended portfolio demonstration, Experimental is required to investigate an engineering hypothesis about the native runtime, and **Stretch** is intentionally deferred.

| Sections | Topic |
| --- | --- |
| 01 to 04 | Objectives, requirements and the complete feature catalogue |
| 05 to 08 | System context, cloud topology, frontend and backend boundaries |
| 09 to 13 | Workflow model, compiler, expressions, connector SDK and the two runtimes |
| 14 to 17 | State machines, scheduling, persistence, messaging and request flows |
| 18 to 21 | Observability, security, reliability and verification |
| 22 to 25 | BYOC, local development, cost management, repository and milestones |
| 26 | Decision register, portfolio evidence and open decisions |

## 01 Product objectives and requirements

The product lets a developer construct a workflow visually, validate and publish an immutable version, run it from an event or a manual command, and inspect its progress and outcome. The platform handles branching, parallelism, long waits, recoverable failures and external integrations without keeping compute active during idle waits.

**Actors and essential use cases**

| Actor | Goal |
| --- | --- |
| Developer | Create, validate, publish, execute and debug workflows |
| Operator | Monitor runs, resolve approvals and unknown outcomes, cancel or rerun failed jobs |
| Organization admin | Manage membership, credentials, quotas and access |
| External system | Send authenticated webhooks or receive connector requests |
| Tester or evaluator | Deploy an isolated sandbox, exercise failure scenarios, inspect infrastructure |

**Functional and non-functional requirements**

- Immutable workflow and connector versions. Every execution references the selected version, artifact and backend.
- At-least-once message delivery, effect-level idempotency where the connector supports it, and reconciliation when an outcome is ambiguous.
- Tenant-scoped access to workflow definitions, runs, secrets and artifacts. The public demo uses restricted connectors.
- Control-plane availability of 99.9% is a design goal, not an SLA. Resilience is single-region; there is no regional disaster failover.
- Performance targets are defined per policy profile (section 24). The benchmark profile targets 100-node workflows, 50 concurrent active executions, 50 native transitions per second and 24-hour waits. Stretch targets of 1,000 nodes, 1,000 runs and 1,000 transitions per second remain unvalidated until measured.

**Scope exclusions**

Billing, connector marketplaces, unrestricted user code, AI agents, cross-runtime migration of a live execution and multi-region failover are excluded. Real-time collaborative editing is a stretch milestone. Draft revision safety is mandatory from the beginning.

**Positioning (v1.3).** An AWS-native visual workflow orchestration platform powered by a runtime-independent compiler, a managed execution backend (AWS Step Functions, the default) and an experimental distributed runtime used to evaluate execution guarantees, performance, cost and operational trade-offs.

**Primary objectives**

1. Build a complete, usable workflow automation platform.
2. Demonstrate practical AWS architecture expertise.
3. Design a visual programming language and workflow compiler.
4. Investigate the benefits and limitations of custom distributed orchestration.
5. Demonstrate evidence-based engineering decisions.

The custom engine is an intentional engineering experiment. It is not unnecessary reinvention, and no user needs it to use the platform.

**Priority labels (v1.3)**

| Priority | Meaning |
| --- | --- |
| Core | Required for the usable platform |
| Flagship | Required for the engineering showcase |
| Experimental | Required to investigate an engineering hypothesis about the native runtime: native orchestration, custom scheduling, worker leases and fencing, native dependency resolution, durable event replay, native fault recovery and comparative runtime benchmarking |
| Stretch | Optional future development: fairness scheduling, compensation and Saga patterns, real-time collaboration, arbitrary workflow composition and extra connectors |

**Non-goals (v1.3).** The project intentionally does not build a custom authentication provider, a custom database, a custom message broker, a custom logging infrastructure, a custom secrets-management service, a general-purpose programming language, a complete Step Functions replacement, or a Kubernetes orchestration platform. Choosing managed services for these is an engineering judgment, not a gap.

## 02 Feature catalogue: workflow studio

The visual editor behaves as a programming environment. A graph is both a design artifact and a source language, and the backend must validate it before publication.

| ID and priority | Capability | Expected behavior |
| --- | --- | --- |
| ST-01 Core | Canvas | Infinite pan and zoom; select, drag, connect, delete and reposition nodes. Control constructs render as containers (parallel, choice, map) with branch regions inside them |
| ST-02 Core | Node library | Search and insert triggers, logic, data and action nodes; reflect connector schemas |
| ST-03 Core | Inspector | Schema-driven forms, input mappings, credential references, timeout and retry settings, and an optional declared output schema |
| ST-04 Core | Typed ports and structure rules | Known-to-known type mismatches rejected with diagnostics; unknown outputs allowed with a warning; edges that cross a region boundary rejected with `E-STRUCT-001` |
| ST-05 Core | Draft lifecycle | Autosave with optimistic revision, restore local draft, resolve conflicting edit |
| ST-06 Core | Validation | Show missing config, cycles, unreachable nodes, invalid references and structure errors; block publish on errors, not on warnings |
| ST-07 Flagship | Expression editor | Autocomplete from declared schemas or the last execution’s stored output; syntax errors with spans, typed previews, safe evaluation |
| ST-08 Flagship | Editor history | Undo and redo, batch operations, copy and paste, multi-select |
| ST-09 Flagship | Graph layout | Automatic layout per region, minimap, keyboard navigation, accessible controls |
| ST-10 Flagship | Debug overlay | Render status, elapsed time and errors per node; inspect inputs and outputs |
| ST-11 Flagship | Version diff | Compare node, config and edge changes; separate semantic changes from layout |
| ST-12 Stretch | Advanced debugging | Breakpoints and controlled step execution in native debug sessions |
| ST-13 Stretch | Collaboration | Shared draft editing, presence and comments through a CRDT (Yjs) |

**Studio navigation**

Workflow library, then editor, validation panel, publish dialog and execution explorer. A run can be opened from the graph or started against a previously published version. The editor must never silently execute an unsaved or mutable draft.

## 03 Feature catalogue: management and integrations

| ID and priority | Capability | Expected behavior |
| --- | --- | --- |
| MG-01 Core | Identity and tenants | Sign in, workspace membership, invite and switch organization |
| MG-02 Core | Workflow library | Create, rename, search, duplicate, archive and restore definitions |
| MG-03 Core | Publishing | Validate, compile, select runtime, deploy, version and report failures |
| MG-04 Core | Version history | Pin immutable graph, plan, connector and compiler versions; republish a prior version as a new release |
| MG-05 Core | Manual trigger | Start a version with explicit JSON input and an idempotency key |
| MG-06 Core | Webhook trigger | Verify sender and replay protection; accept asynchronously |
| MG-07 Flagship | Scheduled trigger | Cron or rate, timezone, enabled state; store schedule ID |
| MG-08 Core | Credentials | Encrypted values, reference selection, connection test, revoke and delete |
| MG-09 Flagship | Connector framework | Versioned inputs and outputs, OAuth refresh, rate and error policies, reusable SDK |
| MG-10 Flagship | Starter connectors | HTTP allowlist, mock order API, JSON transform, then one or two of GitHub, Slack, S3 |
| MG-11 Flagship | Import and export | Portable graph JSON; never export secret values; revalidate imports |
| MG-12 Flagship | Audit and roles | Owner, admin, developer, operator, viewer; record sensitive changes |
| MG-13 Stretch | Advanced composition | Reusable sub-workflows with explicit input and output contracts and version pins |

**Trigger and connector boundaries**

Connectors receive controlled capabilities from the runtime, never arbitrary AWS access. A webhook resolves the tenant, trigger and published version on the server. Draft test-node execution is a separate bounded operation that uses fixture inputs and requires explicit consent for external writes.

**Connector order.** Build the JSON transform and mock order API first, because they exercise determinism, induced timeouts, rate limits and ambiguous outcomes. Add the HTTP connector next. OAuth connectors (GitHub, Slack) come last and only one or two are required for the demo.

## 04 Feature catalogue: execution and operations

| ID and priority | Capability | Expected behavior |
| --- | --- | --- |
| EX-01 Core | Managed runtime | Compile to Step Functions Standard; execute a pinned deployment |
| EX-02 Experimental | Native runtime | Persist state, dispatch through queues, recover from failures. Opt-in experiment built after the managed platform works (milestones M6 and M7) |
| EX-03 Core | Sequence and choice | Evaluate conditions; execute only the selected branch |
| EX-04 Flagship | Parallel and join | Fan out independent work; the implicit join at the end of a parallel block fires exactly once internally |
| EX-05 Flagship | Bounded iteration | Stable task instance IDs including iteration index; bounded loop counts and concurrency |
| EX-06 Flagship | Wait and approval | Persist waiting state; resume through a timer generation or an authorized decision |
| EX-07 Core | Retries and timeouts | Classify failure, apply bounded retry policy, preserve attempt history |
| EX-08 Experimental | Recovery and cancellation | Lease expiry, duplicate protection, cooperative cancel, unknown-outcome review |
| EX-09 Core | Execution explorer | List and filter runs; graph, timeline, task inspector, status |
| EX-10 Flagship | Live updates | Reconnect and catch up from persisted events; no state held only in a WebSocket |
| EX-11 Flagship | Operations | Queue age, failure trends, backlog, correlation IDs, trace context, DLQ inspection |
| EX-12 Flagship | Runtime comparison | Run the same supported workflow on both runtimes; compare output, latency, cost and recovery behavior |
| EX-13 Stretch | Advanced policies | Weighted fairness, compensation (Saga), bounded replay simulation |
| EX-14 Flagship | BYOC distribution | Local and AWS sandbox presets with documented deploy, destroy and cleanup. A setup CLI is stretch |

**Rerun and replay.** A rerun creates a new execution against an explicitly selected immutable version. Historical replay reconstructs state from recorded transitions and must never reissue external effects. Arbitrary pause or breakpoint semantics are not assumed across runtimes.

## 05 System context and architecture

The platform has six logical planes. The persistence layer is shared infrastructure, but authoritative execution progression belongs to the selected backend and to nothing else.

*Diagram: One backend owns each execution while the other planes serve it (logical architecture · six planes, one execution owner)*

| Plane | Responsibility |
| --- | --- |
| Presentation | Visual editor, dashboards, execution debugging |
| Control | Workflow definitions, identities, versions, credentials, triggers |
| Compilation | Validation, graph analysis, type checking, IR and backend artifact generation |
| Execution | Runtime router, native engine, Step Functions adapter, connector workers |
| Event | Outbox relay, queues, scheduler, durable timers, event propagation |
| Observability | Execution projections, realtime publishing, logs, metrics, traces |

**Runtime ownership.** The runtime router selects the pinned backend once, from the immutable workflow version. Managed tasks invoke trusted Lambda connectors directly from Step Functions. Native tasks use durable commands and work queues. Native state and results go to DynamoDB, and large payloads go to S3. Managed status is reconciled against Step Functions. The execution read model is a projection, never a second orchestrator.

**Never mix owners.** An execution is controlled by Step Functions or by the native engine, never by both. A run is not migrated between runtimes.

**Architectural invariants (v1.2).** These nine rules govern every decision in this specification. A design that breaks one is rejected.

1. Every execution has exactly one orchestration owner and never migrates between runtimes while running.
2. Published workflow versions, compiled artifacts and runtime deployments are immutable.
3. No execution depends on the availability of a browser connection.
4. No execution state exists only in memory. Every transition is validated and persisted before it takes effect.
5. Queue delivery is never the source of truth. Messages may be duplicated, late or lost.
6. Every external operation follows an explicit side-effect policy: idempotent, verifiable or ambiguous.
7. Every tenant-owned resource is reached through tenant-scoped authorization.
8. Read models and secondary indexes are projections. Any actionable result is re-validated against the primary record.
9. Leases and fencing tokens protect internal state only. They never make external effects exactly-once.

**State ownership.** Each category of state has one authoritative writer.

| State category | Authoritative writer | Other components |
| --- | --- | --- |
| Workflow drafts | Control API | Studio reads; the compiler reads one pinned revision |
| Versions, IR and deployments | Compiler and deployment handlers, once; immutable afterwards | Read-only |
| Execution metadata and task instances | Native orchestrator only (in managed mode the reconciler writes projections only) | Workers, API and projector read |
| Attempt items | The worker, through conditional claim and commit on its own attempt | The orchestrator decides whether a result advances the run; the recovery handler marks expiry |
| Outbox and inbox | Whoever commits the transition | The relay only marks items sent |
| Tenant capacity counter | Orchestrator (allocate and release) and the version-guarded drift sweep | Read-only |
| Credentials | Control API (write, rotate, revoke) | Workers read through the secret broker only |
| Projections and WebSocket subscriptions | Projector and realtime handler | The browser reads through the API |

**Build versus buy (v1.3).** Build what makes the product and the compiler distinctive. Buy managed infrastructure for everything else.

| Component | Decision | Justification |
| --- | --- | --- |
| Authentication | AWS Cognito | Established identity infrastructure |
| Workflow editor | Build | Core product capability |
| Workflow compiler | Build | Required to compile visual workflows |
| Expression evaluator | Build a restricted language | Consistent and controlled execution semantics |
| Connector framework | Build | Core integration abstraction |
| Production orchestration | AWS Step Functions | Managed execution and reduced operational responsibility |
| Experimental orchestration | Build | Distributed systems investigation |
| Message queues | Amazon SQS | Managed asynchronous communication |
| Scheduling | EventBridge Scheduler | Managed durable scheduling |
| Database | DynamoDB | Suitable access patterns and managed scaling |
| Object storage | S3 | Managed artifact persistence |
| Observability | CloudWatch and OpenTelemetry | Established monitoring infrastructure |
| Infrastructure provisioning | AWS CDK | Reproducible deployments |

**Alternative orchestration platforms (v1.3).** This comparison is qualitative and written from general knowledge. Verify current features and pricing of each product before publishing it. The project builds on Step Functions and its own experimental runtime only. Inngest and Temporal are documented as alternatives, not implemented.

| Criterion | AWS Step Functions | Inngest | Temporal | Custom AWS orchestration |
| --- | --- | --- | --- | --- |
| Development effort | Low to medium: compile to ASL | Low: step functions in code, but the visual graph must be compiled to code | Medium to high: deterministic workflow code and worker fleet | Highest: reducer, queues, leases, timers, recovery |
| Infrastructure ownership | Fully managed by AWS | Hosted service or self-hosted | Hosted cloud service or a self-run cluster | You own everything on AWS services |
| Execution semantics | Durable state, at-least-once task execution, history and payload limits | Durable steps with retries; code-first | Event-sourced deterministic replay; signals and queries | Whatever you build; at-least-once plus idempotency |
| Operational complexity | Low | Low to medium | High self-hosted, medium hosted | High |
| Cost characteristics | Per state transition | Per execution or step on a plan | Per action on the hosted service, or cluster cost | Usage of Lambda, DynamoDB, SQS plus engineering time |
| Extensibility | Limited to ASL features | High, in code | Very high, in code | Unlimited, and fully yours to maintain |
| Vendor dependency | AWS | Third-party service | Open-source core, optional hosted service | AWS services only |
| AWS learning objectives | High | Low | Low to medium | Highest |

Do not assume the custom runtime will win. The benchmarks and the engineering-effort record decide the outcome, and the final report states when each runtime is the right choice.

## 06 AWS deployment and service responsibilities

| Service | Purpose and deployment decision |
| --- | --- |
| Amplify Hosting or Vercel | Host Next.js. Local and BYOC sandbox use localhost, so hosting is needed only for the public demo |
| API Gateway HTTP API | Authenticated tRPC; separate plain HTTP webhook routes and request throttling |
| API Gateway WebSocket | Managed connection handling with Lambda connect, subscribe and publish handlers |
| Cognito | Tenant users authenticate; the application verifies organization membership |
| Lambda | tRPC control API plus plain HTTP handlers and specialized asynchronous handlers and connectors. No provisioned concurrency initially |
| Step Functions Standard | Managed runtime for structured workflows and callback approvals |
| DynamoDB On-Demand | Control records, native state, execution projections, delivery and credential metadata |
| DynamoDB Streams | Publish committed outbox records through a relay Lambda |
| SQS FIFO and Standard | FIFO for per-run native command serialization; Standard for parallel work queues |
| EventBridge and Scheduler | Domain event fan-out; scheduled triggers, recovery and dispatch sweeps, durable timers |
| S3 | Versioned graph and IR artifacts, input and output references, exports; lifecycle rules |
| KMS and Secrets Manager | One customer-managed key per environment with encryption context for tenants; scoped platform-owned secrets where needed |
| CloudWatch and X-Ray | Structured logs, alarms, service telemetry and trace export through OpenTelemetry |
| IAM, CDK, CloudFormation | Least-privilege roles, reproducible infrastructure, tester-owned deployments |

**Deployment boundaries**

- One AWS region. The initial default is `ap-southeast-1` and it is configurable.
- Lambda functions run without a customer-managed VPC. Avoid NAT Gateway, EC2, ECS, RDS, ElastiCache and ALB baseline costs. Add private networking only when a requirement demands it.
- Keep separate sandbox and production accounts or clearly separated environments.
- **Account quota preflight.** Check the Lambda concurrency quota before deploying. Accounts with a low quota cannot reserve concurrency, so every stack must work without reserved concurrency and rely on event-source maximum concurrency (section 14).

**Services deliberately excluded**

| Service | Reason |
| --- | --- |
| EC2, ECS services, EKS | Continuously running compute is unnecessary; Lambda covers the workload |
| RDS, ElastiCache | Instance baseline costs; DynamoDB covers the access patterns |
| NAT Gateway, ALB | Recurring networking costs; API Gateway and public service endpoints suffice |
| MSK, OpenSearch | SQS, EventBridge and DynamoDB projections are enough initially |

## 07 Frontend architecture

Next.js serves the application shell and routes. The workflow editor is a client-side system with isolated state stores. The backend remains authoritative for publishing, authorization and execution.

**Application structure**

- Organization workspace, workflow library, workflow studio, execution explorer, connector and credential management, approval inbox, runtime comparison and system monitoring.
- Workflow studio: infinite canvas, node library, configuration inspector, expression editor, input and output schema inspector, validation panel, execution debugger, command history, version comparison.

**Studio layout.** Top bar with workflow name, version, runtime, validate and run. Left node library (triggers, actions, logic, data, integrations, control flow). Centre canvas. Right inspector (configuration, inputs, outputs, credentials, retry policy, timeout, declared output schema). Bottom panel with problems, execution timeline, logs, variables and traces.

**Subsystems**

| Subsystem | Implementation and responsibility |
| --- | --- |
| Application shell | Next.js, TypeScript, accessible Radix and shadcn primitives, organization routes |
| Graph canvas | XYFlow for rendering and interaction. Parent nodes and sub-flows render control containers; custom node and port types; graph overlay for execution state |
| Editor state | Zustand graph store plus a separate selection and UI store; selective subscriptions |
| Server cache | TanStack Query for requests, pagination and invalidation. Store only confirmed server state |
| Command history | Apply and revert intent objects; transactions for multi-node commands |
| Local persistence | IndexedDB draft snapshots keyed by workflow ID and revision; explicit restore |
| Expression editor | Monaco, schema-based suggestions, AST error spans, safe preview |
| Layout and analysis | ELK.js (per region) and Web Workers for layout and validation, with cancellation of stale jobs |
| Execution state | Snapshot plus sequenced WebSocket updates; separate read-only store; virtualized timeline |
| Collaboration | Yjs as a stretch; collaborative draft state separated from published state |
| Testing | Vitest for logic, Playwright for flows |

**Keep these states separate:** the editable graph, selected UI elements, server-synchronized workflow metadata, live execution state, local command history and any collaborative document state.

**Editor state flow.** The graph store applies a command, updates the affected nodes and records the inverse. A background validator returns diagnostics for that revision. A debounced save sends `expectedRevision`; the API rejects stale writes with 409. The client offers merge or reload rather than silently replacing a newer draft. Frontend validation is advisory and the compiler repeats every check.

**Capabilities to build yourself:** undo and redo, typed connection validation, container and region rules, dynamic forms from connector schemas, execution visualization over the graph, graph diffing between versions, expression autocomplete from declared schemas, optimistic draft saving with conflicts, recovery after a browser refresh, and selective subscriptions that avoid whole-canvas re-renders. Use XYFlow for canvas fundamentals rather than rebuilding them.

**Performance and accessibility.** Memoize node components and use stable selectors. Virtualize large logs and fetch artifacts only on demand. Benchmark 100-node workflows first, then larger graphs with measured frame time and memory. Document keyboard and screen-reader alternatives for every canvas action.

**State interaction (v1.2).** Seven kinds of state stay isolated so an update to one never re-renders or corrupts another.

| State | Holds | Lives in | Mutated by | Persistence |
| --- | --- | --- | --- | --- |
| Editable workflow | Nodes, edges, configuration | Zustand graph store | The command engine only | IndexedDB snapshots, then the server draft |
| Selection and UI | Selection, viewport, panels | Separate UI store | UI events | Not persisted |
| Confirmed server state | Metadata, versions, run lists | TanStack Query cache | Server responses | Server |
| Command history | Applied intents and inverses | Command engine | Graph commands | Session only |
| Validation | Diagnostics per revision | Web Worker results | Worker, keyed by revision | None; recomputed |
| Live execution | Snapshot plus sequenced events | Read-only execution store | WebSocket and catch-up | Server (durable events) |
| Local recovery | Draft snapshots by workflow and revision | IndexedDB | Autosave | Local until saved |

Only the command engine mutates the editable graph. Execution overlays render from a separate store joined by node ID, so live updates never touch editable state. Validation results for an older revision are discarded.

**Frontend design targets.** These are targets to measure, not results. Revise them with real data from M3 and M5.

| Measure (100-node graph) | Design target | Measured | Stretch (500 nodes) |
| --- | --- | --- | --- |
| Pan, zoom and drag frame time | Median 16.7 ms or less, P95 33 ms or less | Pending | P95 50 ms or less |
| Incremental validation after an edit | P95 100 ms or less | Pending | 300 ms or less |
| Expression autocomplete | P95 100 ms or less | Pending | Not set |
| Memory after 30 minutes of editing | 300 MB or less, no growth trend | Pending | Not set |
| Autosave recovery after a forced refresh | No committed command lost | Pending | Not set |
| WebSocket reconnect and catch-up | 3 s or less for a 1,000-event run | Pending | Not set |

## 08 Backend domain architecture and API contract

Use a tRPC control-plane API on one Lambda, with a few plain HTTP handlers for webhooks, approval links, OAuth callbacks and signed redirects. Layering rule: handlers only parse input and call framework-independent services, services never import HTTP or AWS SDK code directly, and a dependency-boundary lint rule in CI enforces it. The compiler, native reducer, expression evaluator and connector SDK are framework-independent packages. Deploy separate Lambda handlers where workload, failure domain or IAM policy differs. Avoid private HTTP calls between internal modules.

**Bounded contexts**

| Context | Ownership and deployment |
| --- | --- |
| Identity and organizations | tRPC routers and middleware; Cognito token verification, membership, RBAC |
| Workflows and compilation | Draft and version APIs, compiler library, asynchronous publish handler |
| Deployment and triggers | AWS adapter, deployment operations, webhook and schedule management |
| Execution and scheduling | Router, native reducer and bounded scheduler, managed adapter |
| Connectors and credentials | Registry, secret broker, versioned executor handlers |
| Delivery and recovery | Streams relay, SQS commands, lease, timer and outbox reconciliation |
| Observability and audit | Projector, WebSocket publisher, audit data, operational views |
| Quotas | Execution limits, tenant capacity counters, kill switch |

**Clean architecture boundaries.** Infrastructure adapters (HTTP, SQS, EventBridge) call application use cases, which operate on the domain model and domain policies. Domain code does not import the AWS SDK. Interfaces such as `ExecutionRepository` (`findById`, `commitTransition`), `TaskDispatcher` (`dispatch`) and `DurableTimer` (`schedule`) have DynamoDB, SQS and EventBridge Scheduler implementations in production and in-memory implementations in unit tests and local mode.

**Deployment units**

| Unit | Technology | Responsibility |
| --- | --- | --- |
| Control API | tRPC on Lambda | Typed RPC API; bundle small to limit cold starts |
| Trigger gateway | Lightweight Lambda | Webhooks and normalized triggers |
| Compiler handler | TypeScript Lambda | Compilation and publishing |
| Deployment handler | TypeScript Lambda | Runtime deployments |
| Execution router | TypeScript Lambda | Runtime selection and execution start |
| Native orchestrator | TypeScript Lambda | Native state transitions from FIFO commands |
| Connector workers | TypeScript Lambda | Task attempts |
| Outbox relay | TypeScript Lambda | Durable message publication |
| Recovery handler | TypeScript Lambda | Outbox, lease, timer and capacity sweeps; dispatch sweep |
| Realtime handler | TypeScript Lambda | WebSocket connections and subscriptions |
| Execution projector | TypeScript Lambda | Unified read models |

Start as a modular monolith with framework-independent domain packages. Extract a handler only when it has its own scaling or IAM boundary. Runtime and worker handlers are plain TypeScript handlers and never load the API layer.

**API resource contract**

| Method and route | Purpose |
| --- | --- |
| POST and GET `/v1/workflows` | Create and list tenant workflows |
| PUT `/v1/workflows/:id/draft` | Save with expected revision; 409 on conflict |
| POST `/v1/workflows/:id/validate` and `/publish` | Validate, or start an asynchronous publishing operation |
| GET `/v1/operations/:id` and `/v1/workflows/:id/versions` | Track publish state; list immutable versions |
| POST `/v1/workflows/:id/executions` | Start a chosen version with an idempotency key; returns 202 |
| GET `/v1/executions/:id`, `/tasks`, `/events`, `/artifacts` | Snapshot, cursor-paged attempts and events, authorized artifact access |
| POST `/v1/executions/:id/cancel` and `/rerun` | Cancel intent, or a deliberate new execution |
| POST `/v1/webhooks/:publicId` and `/v1/approvals/:id/decision` | Validate an external event or an authorized approval |
| POST `/v1/executions/:id/tasks/:taskId/reconcile` | Operator records the outcome of an unknown-outcome task, with evidence |
| CRUD on connectors, credentials, triggers, memberships, audit records | Management surface |

In v1 the Studio calls these as tRPC procedures (for example `workflow.publish` and `execution.cancel`). The paths above describe the resource model. Only webhooks, approval decision links, OAuth callbacks and signed redirects are exposed as plain HTTP routes under `/v1`. A public REST and OpenAPI layer over the same services is a stretch item.

**API standards.** Cursor-based pagination, idempotency keys on write commands, structured error bodies, request correlation IDs, optimistic revision checks, end-to-end tRPC types, Zod validation, explicit versioning, tenant authorization on every route, and no stored credential plaintext in any response.

## 09 Workflow source model and semantics

A workflow is a typed directed graph, G = (V, E), of nodes, edges and named ports, with explicit structured control containers. The portable language supports one entry trigger, sequential tasks, choice, parallel, bounded map, wait and approval. Arbitrary cycles are rejected in the portable subset. Native-only extensions must be marked incompatible with the managed backend, and the compiler rejects unsupported structures for the selected backend.

**Draft model (editor and storage)**

```
WorkflowDefinition { id, organizationId, schemaVersion, revision, nodes[], edges[] }
Node { id, kind, parentId?, region?, connectorVersion?, config, position,
       retryPolicy?, timeoutMs?, declaredOutputSchema? }
Edge { id, sourceNodeId, sourcePort, targetNodeId, targetPort }
WorkflowVersion { workflowId, version, graphRef, irRef, hash, compilerVersion,
                  connectorVersions[], runtime, deploymentRef, executionPolicy, createdAt }
```

**Containers and regions.** `parallel`, `choice` and `map` are container nodes. Each holds named regions (branches, cases, body) through `parentId` and `region`. A region has one entry and one exit. A join is implicit at the end of a `parallel` container, so no user-visible Join node exists. Edges are valid only inside a region or between consecutive items of one sequence. An edge that crosses a region boundary is error `E-STRUCT-001`.

**Node categories**

| Category | Initial node types |
| --- | --- |
| Triggers | Webhook, manual, schedule |
| Actions | HTTP request, mock order API, then one or two of GitHub, Slack, S3 |
| Data | Transform, filter, merge, JSON parsing |
| Logic | Condition, switch |
| Control flow | Parallel, bounded for-each |
| Timing | Wait, delay |
| Human interaction | Approval |
| Composition | Sub-workflow (stretch) |
| Code | Restricted expression execution only |

**Execution semantics**

| Construct | Required behavior |
| --- | --- |
| Task | Stable task identity; validate mappings and output; create attempt history |
| Choice and switch | Evaluate once using shared expression semantics; record the branch decision; skip inactive paths |
| Parallel | All activated branches must complete under the join policy (`all-succeed` in v1); the successor is scheduled at most once |
| Map and for-each | Expand bounded iterations with stable IDs that include the iteration index; collect results in order |
| Wait and approval | Persist continuation and deadline; resume only on a matching signal or timer generation |
| Failure | Retry only allowed errors; otherwise follow the explicit catch or fail path |
| Cancel | Stop new dispatch; report any in-flight or uncertain external effects |

**Versioning invariants**

- Published graph, IR and executable connector versions are immutable. Hash canonical semantic bytes, not node layout, and keep the full graph separately for display.
- Draft save is optimistic. Publish captures one exact draft revision and creates a pending deploy operation. The active version pointer advances only after the deployment is verified.
- Never delete artifacts or deployments used by active executions. Revert by publishing a new version or by explicitly choosing a retained version.
- If version 4 is running when version 5 is published, existing executions continue on version 4.

**Language rules: scoping, access and errors (v1.2).** These rules are normative. The diagnostic codes are new in v1.2.

- **Output access.** A node may read outputs only from nodes that dominate it in the same or an enclosing region.
- **Inactive branches.** An unconditional read of an output from a branch that may not run is a compile error (`E-SCOPE-001`). An explicitly optional read yields null. At runtime a skipped task is SKIPPED and has no output, and an unguarded read fails with `SCOPE_VIOLATION`.
- **Iterations.** Inside a map, a node sees its own iteration and everything outside the map that dominates it. Outputs of other iterations are not addressable (`E-SCOPE-002`). After the map, only the aggregate is visible: an array ordered by input index, regardless of completion order.
- **Variables.** Variables are immutable bindings created by declared outputs or by the map item and index. There are no mutable globals in v1, and shadowing is rejected.
- **Dependencies.** A dependency is an incoming edge or a data reference. A data reference with no control path behind it is `E-DEP-001`.
- **Parallel.** The v1 join policy is all-succeed. The first failure stops new work in sibling branches, running siblings settle, and then the error propagates.
- **Error propagation.** A failure goes to the nearest enclosing catch region. An unhandled failure fails the execution.
- **Limits.** Maximum iterations, fan-out and per-map concurrency come from the policy profile. A static violation is a compile warning, and a dynamic one fails with `LIMIT_EXCEEDED`.

## 10 Compiler and intermediate representation

The compiler turns the editor graph into a framework-independent executable representation. It is a distinct module with a deterministic pipeline and detailed diagnostics, and it treats a workflow like source code.

**Pipeline**

| Stage | Implementation and output |
| --- | --- |
| Parse and validate | Zod and JSON Schema checks; unique IDs, valid handles, node configuration, schema version |
| Build graph | Adjacency index; reachability with BFS or DFS; Kahn topological order; cycle detection with DFS |
| Structure check | Verify regions: one entry and one exit, no edge crossing a region boundary (`E-STRUCT-001`), containers well formed |
| Semantic checking | Required inputs, available upstream references, branch and join consistency, connector capabilities |
| Type checking | Gradual typing (below); structural schema compatibility |
| Lower to IR | Block tree with stable path IDs, typed mappings, policy and dependency metadata |
| Capability checks | Runtime feature table; reject invalid backend combinations; estimate bounds |
| Generate artifacts | ASL for Step Functions and a native plan; stable serialized hash and diagnostic map |

**Gradual typing**

- Every port has a JSON Schema or `unknown`. Connector outputs and declared outputs are known. HTTP bodies and parsed JSON default to `unknown`.
- A known-to-known mismatch is an error. An `unknown` value flowing to a typed input is warning `W-TYPE-UNKNOWN`, which does not block publishing.
- A user can attach a declared output schema, for example by inferring one from a pasted sample. The runtime validates the real output against it and fails the task with class `SCHEMA_VIOLATION`, so declared types are a checked contract.
- Every task validates its input mapping against `inputSchema` before dispatch.

**IR**

```
Plan   { irVersion, compilerVersion, workflowId, version, root: Block,
         requiredConnectors[], artifactHash }
Block  = Step[]
Step   = Task | Choice | Parallel | Map | Wait | Approval | End
Task     { id, connector: {id, version}, input: Mapping, result: Binding,
           timeoutMs, retry }
Choice   { cases: { when: Expr, body: Block }[], default: Block }
Parallel { branches: Block[], joinPolicy: "all-succeed" }
Map      { items: Expr, body: Block, maxItems, maxConcurrency }
```

Every step has a stable path ID such as `root/2/branch1/0` and a `sourceNodeId`, so diagnostics, generated ASL states and execution history map back to the canvas.

**Backend interface**

```
interface BackendCompiler<TArtifact> {
  validateCapabilities(plan: Plan): CompilationDiagnostic[];
  generate(plan: Plan): TArtifact;
}
```

Implement `StepFunctionsCompiler` (Plan to ASL) and `NativeCompiler` (Plan to dependency-counter plan).

**Algorithms**

| Problem | Algorithm |
| --- | --- |
| Cycle detection | DFS |
| Topological ordering | Kahn’s algorithm |
| Reachability | BFS or DFS |
| Dependency resolution | Adjacency lists and dependency counters |
| Branch analysis | Region traversal and dominance on the block tree |
| Version comparison | Semantic graph diff that ignores layout |
| Critical path estimate | Weighted DAG traversal |
| Expression parsing | Pratt or recursive descent |

**Verification.** Test valid and invalid graphs, branch dominance, unreachable nodes, duplicate IDs, nested maps, unbound inputs, structure violations and deterministic artifact hashes. For backend parity, generate fixtures with valid structured graphs and compare observable outputs, branch choices and error classifications across runtimes. Limit fan-out, iterations and projected execution-history growth, and compile invalid or unbounded workflows into diagnostics, never into a partial executable plan.

**Compiler stage contracts (v1.2).** Every stage is a pure function of its input. Analysis stages accumulate diagnostics, and later stages do not run if an earlier stage reported an error.

| Stage | Input to output | Example diagnostics | Test focus |
| --- | --- | --- | --- |
| Parse and schema validation | Editor JSON to typed graph document | `E-SCHEMA-*`: unknown node type, duplicate ID, bad handle | Malformed corpus |
| Graph construction | Document to adjacency graph with regions | `E-GRAPH-*`: dangling edge | Golden graphs |
| Structural analysis | Graph to region tree | `E-STRUCT-001` cross-region edge, `E-STRUCT-002` cycle, unreachable-node warning | Property tests |
| Semantic analysis | Region tree to bound references | `E-SCOPE-001`, `E-SCOPE-002`, `E-DEP-001`, `E-BIND-*` | Scope corpus |
| Type checking | Bound graph to typed graph | `E-TYPE-*`, `W-TYPE-UNKNOWN` | Type matrix |
| IR generation | Typed graph to block-structured IR with stable task instance IDs | Internal error only if an invariant breaks | Same input gives the same hash |
| Capability and resource analysis | IR plus target backend to accepted or rejected | `E-CAP-*` unsupported feature, `W-LIMIT-*` | Capability matrix tests |
| Backend artifact generation | IR to native plan or ASL | `E-GEN-*` | Golden ASL and native plans, parity suite |

**IR contract additions.** Besides tasks, choices, parallel blocks, maps and waits, the IR carries: catch blocks keyed by error class, retry policies, timeout policies, cancellation behaviour per task (cooperative or not), input and output bindings, nested block structure, maximum iterations and fan-out, and stable task instance IDs built from the block path plus the iteration index.

**Worked example (illustrative).** One small workflow, shown at three levels. The editor JSON has an HTTP node `fetch`, a choice `paid` and an HTTP node `notify`.

```
IR (block-structured)
sequence [
  task fetch  connector=http@1.2.0 retry={max:3,backoff:2} timeout=30s effect=read
  choice paid evaluate=e1(fetch.output)
    then: sequence [ task notify connector=http@1.2.0 effect=idempotent-write ]
    else: sequence [ ]
]

Native plan
tasks: fetch(deps=[]), paid(deps=[fetch]), notify(deps=[paid:then])
join counters: none; skip decision for notify when e1 is false

ASL (managed backend, no expression lowering)
StartAt fetch
fetch: Task (Lambda invoke connector-http), Retry MaxAttempts 3, TimeoutSeconds 30, Next eval-paid
eval-paid: Task (Lambda invoke expression-evaluator, expressionId e1), ResultPath $.paid, Next paid
paid: Choice on $.paid.value == true -> notify, Default -> done
notify: Task (Lambda invoke connector-http), End
done: Succeed
```

**Supported type subset (v1.2).** Supported: string, number, integer, boolean and null; arrays with an items schema; objects with properties, required and boolean `additionalProperties`; nullable values as a union with null; optional properties (not in `required`); enums of primitives; and `unknown`. Not supported, and rejected with `E-SCHEMA-UNSUPPORTED`: recursive `$ref`, `allOf`, `anyOf` and `oneOf` beyond nullable unions, `patternProperties` and conditional schemas.

Structural compatibility: A is assignable to B if every required property of B exists in A with an assignable type. Extra properties are allowed unless `additionalProperties` is false. Integer is assignable to number. Null is assignable only to nullable types. `unknown` flows to any type with a `W-TYPE-UNKNOWN` warning, and any type flows to `unknown`. Compile-time warnings cover unknown flows and possibly-null reads. Runtime `SCHEMA_VIOLATION` covers declared outputs that do not match their schema.

## 11 Expression language and connector SDK

**Expression language**

Expressions are evaluated by our own restricted language, never by unrestricted JavaScript. The pipeline is source, tokenizer, parser (Pratt or recursive descent), abstract syntax tree, semantic validator against the workflow context, then a bounded evaluator.

```
{{ nodes.customer.output.email }}
{{ nodes.order.output.total > 1000 }}
{{ upper(nodes.customer.output.name) }}
{{ execution.startedAt }}
```

- **Supported:** arithmetic, comparisons, booleans, null handling, arrays, safe object access, an allowlisted function library, references to upstream outputs, execution context variables.
- **Semantics frozen before M2 ends:**
  - Numbers are IEEE doubles with integer-safe range checks. Money values are strings handled by allowlisted decimal functions.
  - No implicit coercion except number to string in `concat`. Comparing different types is an error, not false.
  - A path through a missing property returns `null`; `required()` turns `null` into an error.
  - Evaluation errors carry a span, a code and the node ID, and fail the task with class `EXPRESSION_ERROR` without retry.
- **Rejected at parse time:** prototype traversal, process globals, arbitrary calls, dynamic code, filesystem and network access.
- **Limits (configurable policy):** AST depth 32, 10,000 operations, 256 KiB input, 64 KiB output.
- **One evaluator everywhere.** The compiler, the native reducer and a trusted evaluator Lambda all import the same package.
- **No lowering to ASL in v1.** In managed mode, choice conditions and input mappings run in the evaluator Lambda, which returns a boolean or a mapped object. This adds about one transition per evaluated expression, and benchmarks report it. A later optimization is allowed only for pure path references, and only after a differential test finds no difference between the two paths.
- **Tests:** parse then print returns the same AST; evaluation is deterministic; a fuzzer shows every generated expression terminates within the operation limit.

**Connector extension contract**

```
interface ConnectorAction<I, O> {
  id: string; version: string;
  inputSchema: JsonSchema; outputSchema: JsonSchema;
  effect: "read" | "idempotent-write" | "non-idempotent-write";
  execute(ctx: ConnectorContext, input: I): Promise<O>;
}
```

`ConnectorContext` provides `executionId`, `taskInstanceId`, a stable `idempotencyKey`, a credential provider, a controlled HTTP client, a redacted logger and an `AbortSignal`. The SDK applies schema checks, timeout, error normalization, pagination and scoped authentication. For OAuth, serialize refresh or use conditional updates to avoid token races.

**SDK components:** connector registry, schema validation, authentication providers (API key, bearer token, OAuth 2.0, AWS IAM), HTTP client, error normalizer, credential resolver, rate-limit policy, pagination utilities, execution telemetry.

**Connector order and engineering target**

| Connector | Engineering target |
| --- | --- |
| JSON transform and mock order API | Deterministic data, induced timeouts, rate limits, ambiguous outcomes and duplicate responses |
| HTTP | Allowed destinations, safe redirect policy, timeout and response size bounds |
| GitHub or Slack (one or two) | OAuth scopes, rate responses, validated actions |
| S3 | Constrained bucket and prefix and role; no caller-supplied ARN |

Connector implementation versions are pinned together with the workflow version. Pinning only the workflow JSON is insufficient if worker code later changes incompatibly.

## 12 Managed execution backend

Step Functions Standard owns orchestration, retries, waits and supported callbacks for managed runs. Standard fits long-lived workflows, whereas Express has a five-minute limit and no callback integrations. The platform caps runs far below AWS limits. This backend is the default runtime and is built first, right after the compiler (milestone M2) and covers the portable subset of the language.

**Backend abstraction.** Both runtimes implement one interface. The router selects the backend from the immutable version, and an active execution is never switched between runtimes.

```
interface ExecutionBackend {
  deploy(plan: Plan): Promise<RuntimeDeployment>;
  start(request: StartExecutionRequest): Promise<RuntimeExecutionHandle>;
  cancel(handle: RuntimeExecutionHandle): Promise<void>;
  signal(handle: RuntimeExecutionHandle, signal: ExecutionSignal): Promise<void>;
  getStatus(handle: RuntimeExecutionHandle): Promise<ExecutionStatus>;
  getCapabilities(): RuntimeCapabilities;
}
```

**IR to ASL mapping**

| IR operation | Generated ASL |
| --- | --- |
| Task and data transform | Task invoking a qualified connector or evaluator Lambda; Pass where safe |
| Choice | Evaluator task, then Choice on its boolean result, with an explicit default |
| Parallel | Parallel with one branch per block |
| Map | Map with bounded concurrency and a maximum item count |
| Wait and approval | Wait; callback Task with a server-side task token |
| Complete and failure | Succeed and Fail; Retry and Catch for classified errors |

**Managed-mode connector execution.** A Step Functions Task invokes a shared connector executor Lambda, which validates inputs, resolves the credential, runs the operation, persists the result to S3 and returns a reference. Simple managed tasks do not pass through SQS, which avoids extra messaging cost and latency.

**Deployment and start protocol**

1. Create a pending publish operation. Persist the exact input revision, desired graph hash and a deterministic state machine name (derived from a hash of organization and workflow, since names are length limited).
2. Generate ASL from trusted templates. Allowlist Lambda version ARNs and use a preapproved IAM execution role. Users never supply roles or ARNs.
3. Create or update one logical state machine per workflow, publish an immutable version, reconcile uncertain AWS responses, and store the qualified version ARN. Starting against an unqualified ARN would use the latest revision and break version pinning.
4. Start executions with a deterministic name and canonical input against the version ARN. On a timeout or an already-existing name, reconcile instead of creating a second run.

Handle these failures with a persisted operation, deterministic names, conditional updates and reconciliation: AWS succeeds but the database write fails, a publish is retried, quotas are reached (state machines per account), two publishes happen at once, and old versions are still referenced by running executions.

**Limits the compiler and adapter must respect**

| Limit | Handling |
| --- | --- |
| Input and output of 256 KiB per state | Store payloads in S3 and pass references |
| 25,000 history events per Standard execution | Bound loops and fan-out; reject plans whose estimate exceeds a safety threshold |
| State transition throttling and cost | Track billable transitions including retries |
| Execution duration | Platform cap far below the one-year maximum |
| State machine definition size and account quotas | Capability check at compile time |

Keep a managed read projection and reconcile it with `DescribeExecution` and `GetExecutionHistory`. Standard orchestration semantics do not guarantee exactly-once third-party effects.

**Version, deployment and publication protocol (v1.2).** The model is Workflow, then immutable Workflow Version (graph artifact and IR), then one deployment record per backend (native and Step Functions). Each execution references exactly one immutable deployment. Running the same version on both backends for a fair comparison therefore needs no migration.

1. Publishing writes a pending deployment operation record (`DEPLOY#n`) with a conditional create, so two users publishing at once cannot both claim the same version number.
2. The Step Functions state machine name is deterministic: workflow ID, version number, compiler version and artifact hash.
3. If the AWS response is lost, the retry describes the state machine by that name, compares the stored artifact hash and adopts it when it matches. A mismatch marks the deployment FAILED and never reuses the name.
4. Only after the deployment is verified does the record become ACTIVE. Executions can only start against ACTIVE deployments.
5. Connector Lambda versions, the evaluator package version and the compiler version used for a deployment are published, pinned by qualified version ARN (mutable aliases are never used as execution references), and never deleted while any running execution or retained deployment references them.

**Default runtime (v1.3).** Step Functions Standard is the default backend for normal execution, hosted demonstrations, supported production-oriented workloads, standard approval workflows and long-running orchestration. The platform relies on AWS for durable orchestration, state progression, supported retry mechanisms, parallelism, execution history and long waits. The platform’s own contribution is everything around the state machine: compiling visual workflows into definitions, the publication protocol, the evaluator hop, connector workers, status reconciliation, concurrency control and the execution explorer.

**Managed-runtime concurrency (v1.3).** SQS event-source limits do not govern Step Functions executions, so the managed path needs its own controls:

- Admission checks the tenant execution quota and increments the tenant counter when an execution starts. The decrement happens when the terminal status is reconciled from the EventBridge event or from `DescribeExecution`, and drift is corrected by releasing individually verified stale reservations (amendment A1).
- Map states set an explicit `MaxConcurrency` from the policy profile. Parallel states have no such field, so the compiler enforces a maximum branch count and fan-out instead.
- Connector Lambda functions use reserved concurrency only where the account quota allows it. The preflight sums their limits with those of the native workers.
- The Step Functions start rate is throttled by the router.

**Retry semantics for non-idempotent connectors (v1.3).** The compiler emits ASL `Retry` only for connectors whose effect type is read or idempotent write. A non-idempotent connector gets no automatic retry. Its `Catch` routes an ambiguous failure to a task that records UNKNOWN\_OUTCOME and stops dependents, so managed mode follows the same side-effect policy as the native runtime.

## 13 Experimental native distributed execution runtime

Native mode owns the workflow state machine and translates events into durable transitions. No long-lived orchestrator runs. Worker handlers execute exactly one connector attempt and never decide successors. This is the most technically demanding component. It is built after the managed platform works end to end, as a bounded engineering experiment.

**Research objective (v1.3).** Evaluate whether a custom serverless orchestration engine can provide additional execution control, observability or cost advantages for defined workflow workloads, and characterize the engineering costs of owning that runtime. The runtime is opt-in per workflow deployment. It does not replace Step Functions as the default.

**Required experimental capabilities**

| Capability | Required |
| --- | --- |
| Sequential tasks | Yes |
| Conditional branching | Yes |
| Bounded parallel execution | Yes |
| Retry policies | Yes |
| Transactional outbox | Yes |
| Idempotency | Yes |
| Worker leasing and fencing | Yes |
| Durable timers | Yes |
| Recovery from worker failure | Yes |
| Unknown external outcomes | Yes |
| Advanced fairness scheduling | No |
| Arbitrary graph execution | No |

The runtime does not replicate every Step Functions feature. It implements enough of the shared execution model to demonstrate meaningful differences and to validate the hypotheses in section 21. The correctness requirements in sections 14 to 16 still apply in full to everything it implements.

*Diagram: Every native transition is one transaction, and results return through the same FIFO group (native command processing · one transaction per transition)*

**Core principle: event-driven transitions.** The orchestrator never stays running while waiting for a task. It receives a command, loads authoritative state, calculates the legal transition, commits new state and event records in one transaction, requests subsequent work through the outbox, and exits. The next command reloads state in a possibly different invocation.

**Reducer boundary**

```
reduce(state, command) -> { nextState, events[], outbox[], updates[] }
```

The reducer is pure: no network calls and no AWS SDK. It evaluates legal transitions against the tables in section 14, branch activation and dependency counters. The infrastructure adapter commits revision-checked changes with command deduplication and outbox records. The reducer is unit tested exhaustively and runs identically against in-memory adapters in local mode.

**Deterministic reducer contract (v1.2).** The reducer is `reduce(state, command) -> TransitionResult`, where the result holds the next state, events, outbox items and updates. It must not read the system clock, generate random numbers, call AWS services or the network, or access any database. Time, identifiers and jitter seeds are supplied by the infrastructure adapter before the call and are recorded inside the command or the resulting events: the current time, new attempt IDs, event IDs and the retry jitter seed. Replaying recorded commands against the same initial state therefore always produces the same events, which makes replay tests and property-based tests possible.

**Three state machines, three owners.** The execution and the task instance are owned by the orchestrator. The worker attempt is owned by the worker through the conditional claim and commit protocol on its own attempt item. A worker may record a result, but only the orchestrator decides whether that result advances the workflow.

**Who writes what**

- The orchestrator is the only writer of execution metadata (revision, status, counters).
- A worker claims an attempt, executes, then writes an immutable result artifact reference and a result command to the outbox in one transaction scoped to its own attempt item. It never modifies execution metadata.
- The relay publishes the result command to the execution’s FIFO group, where the orchestrator verifies attempt ID and fence token and applies the result.

**Worker protocol**

```
TaskDispatch { organizationId, executionId, taskInstanceId, attemptId,
               connector: { id, version }, inputRef, idempotencyKey, deadline }
AttemptLease { attemptId, ownerId, fencingToken, expiresAt }
```

Steps: validate message, claim attempt (conditional write that increments the fence), resolve connector version and credentials, evaluate inputs, execute with the stable idempotency key, validate output against `outputSchema` and any declared schema, persist result and result outbox, finish. A stale worker whose lease expired has its result recorded as a `LATE_RESULT` event and never applied. This protects internal state; it cannot undo an external effect that already happened.

**Lambda and SQS configuration**

- Partial batch failure reporting on every queue consumer; dead-letter queues per workload.
- Visibility timeout of at least six times the function timeout plus the batching window.
- FIFO consumers stop processing a message group after its first failure and report the remaining items as unprocessed.
- Worker concurrency through event-source `maximumConcurrency`, not reserved concurrency (section 14).
- Native tasks are limited to the worker Lambda timeout. The capability table lists tasks over 15 minutes as unsupported on this backend and there are no heartbeats in v1.

**Large fan-out.** DynamoDB transactions allow at most 100 distinct items and 4 MB. Expand wide fan-outs through bounded, resumable continuation commands rather than one huge transaction.

**Runtime capability matrix (v1.2).** The compiler rejects a workflow that uses a feature the chosen backend does not support (`E-CAP-*`).

| Capability | Native engine | Step Functions Standard |
| --- | --- | --- |
| Sequence, choice, parallel, bounded map | Supported | Supported |
| Durable waits | Supported (timers) | Supported (Wait state) |
| Human approval | Supported (approval record) | Supported (callback pattern) |
| Shared expression evaluation | Supported in process | Supported through the evaluator Lambda hop |
| Tasks longer than 15 minutes | Unsupported in v1 (no heartbeats) | Possible through callbacks, not exposed in v1 |
| Per-attempt control (leases, fences, attempt events) | Supported | Limited to state events |
| Unknown-outcome reconciliation | Supported | Needs an explicit adapter design |
| Cancellation | Cooperative, settles before CANCELLED | StopExecution interrupts; external effects may be uncertain |
| History limit | Bounded by item and policy size | 25,000 events and 256 KiB payload |
| Custom breakpoints | Stretch | Unsupported |

**Runtime parity.** Parity does not mean identical internals. It means equivalent outputs, equivalent branch decisions, consistent expression results, the same result ordering for map aggregates, and compatible error classes. Documented differences cover cancellation, recovery model, timing and history limits. The parity suite compares normalized results, never internal state.

## 14 State machines and scheduling

The tables are the contract. Store them as a typed constant (`from, event, to, guard`) that the reducer enforces, the tests generate from and the docs render. Any transition not listed is rejected and recorded as an `invalid_transition` event.

**Execution**

| From | Event | To | Guard and effect |
| --- | --- | --- | --- |
| REQUESTED | admission accepted | QUEUED | Tenant and global execution quota available |
| REQUESTED | admission denied | FAILED | Error class ADMISSION\_DENIED; nothing dispatched |
| QUEUED | start command | RUNNING | Initial tasks created from the pinned plan |
| RUNNING | no tasks left; none failed | SUCCEEDED | Skipped branches count as complete |
| RUNNING | unhandled task failure | FAILING | Set stopDispatch; sibling attempts settle; FAILED follows when none is in flight (see the settling table below) |
| RUNNING | only timers or approvals remain | WAITING | No READY, DISPATCHED or RUNNING tasks |
| WAITING | timer generation matches, or approval decided | RUNNING | A stale generation is ignored and logged |
| RUNNING | unknown-outcome task and nothing else runnable | RECONCILIATION\_REQUIRED | Independent branches keep running first |
| RECONCILIATION\_REQUIRED | operator records outcome | RUNNING | Returns to the stored continuation (RUNNING, CANCELLING or FAILING), never unconditionally to RUNNING; requires role, evidence note and audit record |
| RECONCILIATION\_REQUIRED | operator abandons, or deadline passes | FAILED | Error class UNRECONCILED |
| RUNNING, WAITING, RECONCILIATION\_REQUIRED | cancel requested | CANCELLING | Persist intent first; set stopDispatch |
| CANCELLING | every task terminal | CANCELLED | Summary lists completed and uncertain external effects |
| RUNNING, WAITING | max-duration timer fires | FAILED | Error class EXECUTION\_TIMEOUT |

SUCCEEDED, FAILED and CANCELLED have no outgoing transitions. If an execution has both waiting and unknown-outcome tasks, RECONCILIATION\_REQUIRED wins.

**Task instance**

| From | Event | To | Guard and effect |
| --- | --- | --- | --- |
| PENDING | dependencies met and branch active | READY | Dependency counter reaches zero |
| PENDING | branch inactive | SKIPPED | Decrements downstream join counters |
| READY | tenant and global capacity reserved | DISPATCHED | Creates attempt N, increments tenant inFlight, writes outbox |
| DISPATCHED | attempt claimed | RUNNING | Lease and fence token issued |
| DISPATCHED | dispatch deadline passed, never claimed | READY | Attempt marked EXPIRED; safe to dispatch again |
| RUNNING | result accepted | SUCCEEDED | Fence and attempt ID match |
| RUNNING | retryable failure or safe timeout, attempts left | RETRY\_WAIT | Read and idempotent-write effects only |
| RUNNING | non-retryable failure, or attempts exhausted | FAILED | Error class recorded |
| RUNNING | lease expired or timeout on a non-idempotent write | UNKNOWN\_OUTCOME | No verification available |
| RETRY\_WAIT | retry timer generation matches | READY | New attempt gets a new fence |
| UNKNOWN\_OUTCOME | operator marks succeeded, failed or retry | SUCCEEDED, FAILED or READY | Evidence note required |
| PENDING, READY, RETRY\_WAIT | execution cancel | CANCELLED | No attempt is running |
| DISPATCHED, RUNNING | execution cancel | same state until the attempt settles | Cooperative cancel; a late success is recorded as SUCCEEDED |
| READY | Wait or Approval node starts | WAITING | Timer or approval record created in the same transaction |
| WAITING | timer fires or approval accepted | SUCCEEDED | A rejection is a normal output, not a failure |
| WAITING | approval deadline passes | FAILED | Error class APPROVAL\_EXPIRED |
| WAITING | execution cancel | CANCELLED | Timer generation bumped so a late fire is ignored |

A timeout is an attempt outcome, not a task state. The task state that follows depends on the connector’s effect type.

**Attempt**

| From | Event | To | Guard and effect |
| --- | --- | --- | --- |
| CREATED | worker claims | CLAIMED | Conditional write; fencing token increments |
| CLAIMED | work starts | RUNNING | Lease renewed to the deadline |
| RUNNING | result committed | COMPLETED or FAILED | Fence must match the newest token |
| CLAIMED, RUNNING | lease expires | EXPIRED | Reconciler decides retry or UNKNOWN\_OUTCOME |
| any | result with a stale fence or an old attempt | unchanged | Stored as a LATE\_RESULT event, never applied |

**Scheduling and concurrency algorithm**

1. Receive a per-execution command on the FIFO queue (MessageGroupId is the execution ID). Check persisted command deduplication and load the state revision.
2. When a node succeeds, resolve its active dependents. An unselected branch contributes a skip decision, and a join counts only selected predecessors.
3. Check tenant capacity with a conditional increment on the tenant counter, and atomically mark the task DISPATCHED, allocate the attempt ID, write the event and write the outbox intent.
4. The relay sends to the appropriate Standard task queue. Independent executions and tasks progress concurrently. If capacity is unavailable, the task stays READY (see capacity control below).
5. On completion, verify attempt ID and fence token, release capacity once, resolve successors and record the outcome.

Use revision checks even with FIFO ordering, because retries, duplicate messages and overlapping attempts remain possible. Do not rely on queue ordering for the correctness of external operations.

**Capacity control**

- **Global worker cap:** event-source `maximumConcurrency` on each task queue (minimum 2). Do not use reserved concurrency as the worker throttle: throttled SQS invocations return messages, each return consumes a receive, and a tight limit pushes healthy messages into the DLQ. Keep DLQ `maxReceiveCount` at 5 or more and alarm on throttling. Reserved concurrency is only a backstop for the orchestrator and relay, and only where the account quota allows it.
- **Per-tenant cap:** one item per tenant (`TENANT#id / CAPACITY`) holds `inFlight` and `limit`. The reducer increments it with the condition `inFlight < limit` in the dispatch transaction. The decrement happens in the transaction that moves the attempt to a terminal state, guarded by the attempt’s previous status, so each attempt releases capacity at most once. A drift sweep every 5 minutes recomputes `inFlight` from non-terminal attempts, but it never overwrites the counter blindly. The sweep reads the counter version, lists candidate attempts through the index, verifies each one against its primary item, and counts only attempts that are verified non-terminal. It applies the correction as a conditional update that requires the counter version to be unchanged, so an allocation or release that races with the sweep makes the correction fail and retry on the next pass. Every correction raises an alarm, and a drift that stays uncorrected for several passes raises a louder one. Shard the counter only if benchmarks show conflicts.
- **When capacity is full:** the task stays READY with no per-task timer. A dispatch sweep runs every minute, finds READY tasks through a sparse index bucketed by tenant, and sends a bounded `DispatchReady` command to each owning execution group. Under saturation the delay can reach about one minute, so report READY backlog age as a metric. The reducer also dispatches waiting READY tasks of the same execution whenever one of its attempts completes.
- **Fairness in v1:** dispatch in `readyAt` order within the per-tenant cap. Weighted fair scheduling is a stretch item that needs benchmark evidence.

**Recovery invariants.** A terminal execution never becomes RUNNING. A stale worker cannot commit a newer attempt’s result. A parallel join cannot schedule its successor twice. A cancelled run admits no new tasks. Tenant `inFlight` equals the number of non-terminal attempts at quiescence. Capacity is held by per-attempt reservation records, and the counter changes only in reservation allocate and release transactions; it is never recomputed from index results (amendment A1). Every counter update also increments a version field. Unknown non-idempotent outcomes require reconciliation or operator intervention.

**Cancellation and settling (v1.2).** An execution that has stopped scheduling new work is not the same as one that has settled its outstanding attempts. Two transitional execution states make the difference explicit.

| From | Event | To | Guard and effect |
| --- | --- | --- | --- |
| QUEUED | cancel requested | CANCELLED | No attempts exist |
| RUNNING, WAITING | cancel requested | CANCELLING | Persist the cancel intent; stop dispatch; cancel WAITING tasks and bump timer generations |
| RUNNING | a task fails with no catch path | FAILING | Stop dispatch; sibling attempts settle |
| CANCELLING | all attempts terminal or expired | CANCELLED | Record residual and uncertain external effects |
| FAILING | all attempts terminal or expired | FAILED | Record the original error |
| CANCELLING, FAILING | an attempt ends UNKNOWN\_OUTCOME | RECONCILIATION\_REQUIRED | The pending cancel or failure completes after an operator resolves it |
| RECONCILIATION\_REQUIRED | reconciliation deadline passes | FAILED | Error RECONCILIATION\_TIMEOUT; the task stays UNKNOWN\_OUTCOME and visible |

Added attempt transition: CREATED, when the execution is cancelling, moves to VOIDED through a conditional write, so a worker that tries to claim it later fails the condition. An attempt already RUNNING cancels cooperatively, and its late result is recorded and reported.

Other cases: a timeout after lease expiry moves the attempt to EXPIRED, and the task becomes RETRY\_WAIT for safe effects or UNKNOWN\_OUTCOME for non-idempotent writes. A rejected approval is a normal output and not a failure. A late worker completion becomes a LATE\_RESULT event and changes nothing.

**Command applicability and ordering (v1.2).** A FIFO group orders messages inside one execution, but commands from different producers (results, timers, approvals, cancel) are not published in causal order, so correctness cannot rely on arrival order. Every command carries a command ID and a precondition, such as the expected task state or fence. The reducer classifies each command before applying it.

| Class | Meaning | Handling |
| --- | --- | --- |
| Duplicate | The command ID was already applied | Acknowledge; no effect |
| Stale | The precondition can no longer hold: old fence, terminal task, old timer generation | Record an ignored event; acknowledge |
| Early | The precondition is not true yet, for example a result whose dispatch is not visible | Defer with a delay up to a bounded count, then park it; the recovery sweep re-evaluates parked commands |
| Applicable | The precondition holds | Apply under a revision check |

**Concurrency boundaries (v1.2).** Four limits protect different things.

| Boundary | Purpose | Mechanism |
| --- | --- | --- |
| Infrastructure | Protect Lambda and account capacity | Event-source `maximumConcurrency` per queue; the sum across all worker queues, the orchestrator, the relay, the evaluator Lambda and the managed runtime start rate stays below the account quota minus headroom, checked by the preflight |
| Organization | Stop one tenant monopolizing resources | The tenant `inFlight` counter and execution admission quota |
| Execution | Limit parallel work in one workflow | Per-execution parallel task limit from the policy profile |
| Connector | Respect external API limits | A per-tenant, per-connector counter item for connectors flagged as rate-limited |

**Scheduling algorithms (v1.2).**

- **Ready-task selection:** within a tenant, tasks dispatch in `readyAt` order up to the tenant cap and the execution parallel limit.
- **Dependency resolution:** dependency counters decrement when a predecessor succeeds or is skipped, and a task becomes READY when its counter reaches zero.
- **Retry scheduling:** the backoff delay uses the recorded time and jitter seed, and the retry is a timer with a generation number.
- **Capacity exhaustion:** the task stays READY, and the dispatch sweep retries it.
- **Backpressure:** admission rejects new executions beyond the policy limit, queue age and READY backlog age raise alarms, and the kill switch stops admission.
- **Fairness:** per-tenant caps plus `readyAt` order in v1. Weighted fair scheduling is a stretch item.

## 15 DynamoDB design and access patterns

Use five domain-specific tables rather than one table per entity or one enormous table. This balances access-pattern fit, IAM boundaries, retention policy and operational simplicity. The schema below is a starting point to validate against expected query volume. Tenant identity is part of every ownership key.

**Tables and key design**

| Table and entity | Partition key and sort key |
| --- | --- |
| ControlPlane: organization | `ORG#id` / `META`, `MEMBER#userId`, `WF#id` |
| ControlPlane: workflow | `ORG#id#WF#id` / `DRAFT`, `VERSION#n`, `DEPLOY#n`, `TRIGGER#id` |
| Executions: metadata | `ORG#id#EXEC#id` / `META` |
| Executions: runtime details | same PK / `TASK#id`, `ATTEMPT#task#n`, `EVENT#zero-padded-seq`, `TIMER#id`, `APPROVAL#id` |
| Credentials | `ORG#id` / `CRED#id` (ciphertext, encrypted data key, version, status) |
| Delivery | `ORG#id#EXEC#id` / `OUTBOX#id`, `INBOX#id`, `LEASE#id`; `TENANT#id` / `CAPACITY` |
| Realtime | `CONN#id` / `META`, `SUB#executionId`; subscription index by authorized execution |

Execution event sequence numbers derive from the execution revision. This is safe because the orchestrator is the only writer of execution metadata.

**Access patterns and indexes**

Define queries before creating indexes. Avoid Scan in normal application requests.

| Access pattern | Index or design |
| --- | --- |
| List tenant workflows and members | Query the tenant partition with a sort-key prefix |
| Fetch a workflow version or execution state | Direct key lookup (strongly consistent for reducer state) |
| List recent tenant or workflow executions | GSI by organization or workflow and createdAt plus ID |
| Execution timeline and attempts | Query the execution partition by sequence or task prefix with a cursor |
| Pending outbox, overdue timer, expired lease | Sparse status-and-expiry GSI; shard by a stable bucket when necessary |
| READY tasks awaiting dispatch | Sparse GSI bucketed by tenant (used by the dispatch sweep) |
| Non-terminal attempts per tenant | GSI used by the capacity drift sweep |
| Webhook and approval lookup | Opaque trigger ID lookup; tenant-scoped approval index with authorization check |
| Membership by user | GSI by Cognito subject; verify membership on the server for every write |

GSIs are read projections. Validate any actionable result against the primary record before acting. Use strongly consistent reads where the reducer needs authoritative state.

**Hot partitions.** Per-execution keys spread normal load. A highly parallel run can still concentrate writes on one execution’s items. Implement bounded fan-out, measure transaction conflicts and only then consider sharded execution state or counters.

**Transaction contents.** A native transition may atomically update the command deduplication record, task state, execution revision, execution event, tenant capacity counter and outbox records. Keep each transaction within 100 items and 4 MB, expanding wide fan-outs through continuation commands.

## 16 Durable events and object storage

**Transactional publication protocol**

Commit the state change, deduplication entry, execution event and pending outbox item in one transaction. An outbox relay reacts to inserts, publishes the stable `eventId` to SQS or EventBridge, then marks the item sent. If the send succeeds but the mark fails, a retry may publish again, so every consumer must be idempotent. The outbox prevents losing intended work; idempotency handles duplicate publication.

- DynamoDB Streams retain changes for 24 hours. Persist pending outbox items with a sparse status index and recover them with a scheduled sweep. Never rely on stream retention alone.
- The relay is a stream event source with bisect-on-error, partial batch failure reporting, 5 retries, a maximum record age well under retention, and an on-failure SQS destination. A skipped record is republished by the sweep.
- Preserve per-execution order when publishing to the FIFO command queue by setting `MessageGroupId` to the execution ID. The FIFO deduplication ID is an optimization only; persisted deduplication is the authority, because FIFO deduplication lasts 5 minutes.

```
EventEnvelope { eventId, eventType, schemaVersion, organizationId, executionId?,
                correlationId, causationId?, occurredAt, payloadRef }
```

**Domain events:** `workflow.version.published`, `execution.requested`, `.started`, `.completed`, `.failed`, `.cancelled`, `task.ready`, `.dispatched`, `.started`, `.completed`, `.failed`, `.retry_scheduled`, `.outcome_unknown`, `approval.requested`, `.resolved`, `timer.elapsed`, `capacity.drift_corrected`.

**Queues and routes**

| Queue or route | Purpose |
| --- | --- |
| execution-requests (Standard) | Accept normalized triggers; the router checks the deduplication record |
| native-commands (FIFO) | Single-owner execution progression; commands grouped by execution ID |
| http, integration and data tasks (Standard) | Independent worker execution with bounded scaling |
| realtime-events (Standard) | Push projection updates; no progression ownership |
| DLQ per workload | Inspect poison messages; redrive only after remediation |

**Communication rules**

| Mechanism | Use for |
| --- | --- |
| REST | User-facing commands and queries |
| SQS | Durable asynchronous work and commands |
| EventBridge | Fan-out of domain events |
| DynamoDB Streams | Publication of persisted outbox records |
| WebSocket | Live browser updates |
| Direct Lambda invocation | Managed-mode execution tasks |

Do not send every operation through every messaging service.

**Object storage layout**

Keep large inputs and outputs out of DynamoDB items and SQS messages. Use private S3 prefixes partitioned by organization, then workflow and version, or execution, task and attempt:

```
organizations/{orgId}/workflows/{wfId}/versions/{n}/{graph.json, compiled-ir.json, backend-artifact.json}
organizations/{orgId}/executions/{execId}/{input.json, execution-summary.json}
organizations/{orgId}/executions/{execId}/tasks/{taskId}/{attemptId}/output.json
```

An `ArtifactReference` holds bucket, key, content type, byte length and checksum. DynamoDB stores metadata and references; workers fetch payloads when needed. Authorize every read and issue short-lived signed URLs, or a deliberately redacted representation, for browser inspection. Do not place secrets in artifacts. Default sandbox artifact retention is seven days. Preserve immutable definition artifacts while any version or execution references them. TTL is cleanup, not a precise scheduler.

**Message classes (v1.2).** Keep five kinds of message separate: user commands (start, cancel, approve), internal orchestration commands (dispatch, timer elapsed, result), domain events (what happened), worker result events, and operational telemetry. Only the first four are durable and use the `EventEnvelope`. Telemetry goes to logs and metrics and is never authoritative. Deduplication scope is the event ID within an organization. Ordering is guaranteed only inside one execution’s FIFO group. Every payload carries a `schemaVersion`, and consumers accept all earlier versions through upcasters.

**Event replay contract (v1.2).** The execution events written inside each transition transaction are the authoritative history. Replay starts from an explicit initial state or a snapshot at a stated revision, applies events in sequence order through the reducer’s apply function, and produces deterministic state. Replay never calls a connector or sends a message. Older event schema versions are upcast before they are applied. Every chaos run ends with a test that replays the recorded events and compares the result with the stored state.

**Artifact immutability (v1.2).** Definition artifacts use content-addressed keys that include the SHA-256 hash, or S3 object versions whose version ID is stored in the reference. Uploads set a SHA-256 checksum, and readers verify it. A cleanup sweep removes artifacts that nothing references after 24 hours. An artifact referenced by any active execution or retained version is never deleted. Retention for everything else follows the policy profile, and every read is authorized and uses short-lived signed URLs.

## 17 Request flows and durable waits

**Webhook execution, end to end**

1. API Gateway receives the webhook. The handler resolves the opaque public trigger ID, validates the signature and timestamp against the raw body, resolves tenant and version, and enforces payload and rate limits.
2. One transaction records the trigger-event deduplication entry, the execution request and the outbox intent. The handler returns 202 after durable acceptance, not after the workflow finishes.
3. The relay sends the execution request. The router reads the pinned runtime and version, reserves execution admission, then starts the managed version or sends a native start command.
4. The selected runtime dispatches tasks. A worker resolves credentials, executes, stores the result artifact and reports the outcome. The runtime progresses only on an authorized, matching result.
5. Execution events are persisted, projected, pushed to subscribers and finalized. A reconciler resolves incomplete starts and missing terminal notifications.

**Idempotency levels**

| Level | Protection |
| --- | --- |
| Webhook | Deduplicate external trigger events |
| Execution | Deduplicate execution requests and manual starts by idempotency key |
| Message | Deduplicate internal commands with persisted records |
| Connector | Protect external side effects with a stable operation key: execution ID, task instance ID and operation name, unchanged across retries |

**Error classification**

| Failure category | Platform behavior |
| --- | --- |
| Invalid input or schema violation | Fail without retry |
| Authentication failure | Fail and request credential repair |
| Rate limit | Retry after the indicated delay |
| Temporary service failure | Retry with exponential backoff and jitter |
| Safe operation timeout (read or idempotent write) | Retry |
| Ambiguous non-idempotent operation | UNKNOWN\_OUTCOME; reconcile or require manual review |

Separate three retry layers: infrastructure delivery retries (SQS), workflow-configured task retries, and external operation reconciliation. Otherwise retries at several layers multiply.

**Long waits and approvals**

Lambda invocations never sleep waiting for a workflow to resume. Native mode writes WAITING, the timer intent and a generation number in one transition. The relay creates a deterministic one-time EventBridge schedule, and when it fires it sends a `TimerElapsed` command to the execution’s FIFO group. The reducer checks the generation, so a late, duplicate or stale timer never resumes a run twice or resumes a cancelled run. A recovery sweep finds overdue timer records and reissues continuations. Scheduler operates at minute-level precision, so specify a tolerance rather than an exact-second guarantee.

Native approvals create a pending approval record and put the execution in WAITING. A decision transaction verifies role, approval status and deadline, then persists the decision and a resume command. Managed mode uses the Step Functions callback pattern. Store the callback token encrypted on the server and never expose it to the browser.

**Connector failure example.** A mock order API creates an order but drops its response. If the provider accepts a stable operation key, the next attempt retrieves the original result. If the effect is non-idempotent and cannot be verified, mark UNKNOWN\_OUTCOME and stop dependents. An operator may record reconciliation evidence and resume through an authorized command. Exactly-once external side effects are not a platform guarantee.

**Cancellation.** Persist cancel intent before invoking the backend cancel. Stop further dispatch, cooperate with in-flight operations where supported, and expose residual or uncertain external effects. A cancelled run is not a rollback of operations that already completed.

**Timer implementation (v1.2).** Durable timers always use EventBridge Scheduler, never delayed messages in the FIFO command queue. Each one-time schedule has a deterministic name built from the execution ID, task ID and timer generation, so a retried creation is idempotent, and it is created with delete-after-completion. The recovery handler deletes leftover schedules of terminal executions. Missed timers are found every minute through the sparse overdue-timer index, and the sweep reissues the `TimerElapsed` command. The generation check makes a late or duplicate fire harmless.

## 18 Real-time and observability architecture

There are two distinct views: the execution explorer for users and operational telemetry for engineers. A browser connection is never a durable store or an authority for runtime state.

| Subsystem | Contract |
| --- | --- |
| User live graph | Node badges, progress, branch status, elapsed time and retry indicators |
| Execution timeline | Persisted events with a normalized sequence, source event ID, `occurredAt` and attempt identity |
| Artifact inspector | Authorized input and output references, redaction, schema and error display |
| Logs and tracing | Structured JSON, `traceparent`, correlation and causation IDs; CloudWatch plus OpenTelemetry and X-Ray |
| Internal dashboards | API error and latency, compiler duration, queue age, worker utilization, throttles, transaction conflicts, overdue timers, pending outbox, DLQ depth, READY backlog age, capacity drift corrections |
| Runtime comparison | Normalized output, transition and attempt metrics, recovery latency, estimated cost per successful run |

**Subscription protocol**

1. At `$connect`, authorize a short-lived, one-time connection ticket.
2. Verify resource access for each subscription. Store connection ID, identity and the authorized execution ID with an expiry. Remove stale connections on delivery failure.
3. Push small status deltas that carry a sequence number.
4. On reconnect, request a snapshot and the events after the last known sequence, deduplicate, and close any gap before resuming live updates.

API Gateway WebSocket connections last at most two hours and time out after ten idle minutes, so reconnection is a core behavior, not an edge case.

**Managed-mode reconciliation.** Step Functions execution status events reach EventBridge on a best-effort basis, so a missing event is not proof that a run never finished. Reconcile on a schedule and on demand against `DescribeExecution`, preserve source event IDs, and never overwrite a terminal state with a stale event.

**Metrics and logging hygiene**

- Use correlation IDs to join application logs, worker traces, execution events and artifacts.
- Keep tenant IDs and execution IDs out of metric dimensions (high cardinality). Put them in logs and traces.
- Set short log retention. Never log credentials, callback tokens, raw authorization headers or unredacted private payloads.
- Track cost metrics: estimated resource consumption per execution, measured transitions per run.

## 19 Security engineering

The threat model assumes multi-tenant hostile inputs, public webhooks, external destinations and encrypted customer credentials. The platform can send user-defined requests to external systems and hold sensitive credentials, so security is part of the architecture from the start. The initial demo uses allowlisted connectors and no untrusted executable code.

**Authentication and authorization.** User, Cognito user pool, JWT, API Gateway authorizer, tRPC middleware authorization, then a tenant-scoped repository. Authentication establishes who the user is. Authorization decides which resources they may access and is checked at every route and every WebSocket subscription, not only in the UI.

**Roles**

| Role | Permissions |
| --- | --- |
| Owner | Complete organization control, including roles |
| Admin | Manage members, credentials and policy |
| Developer | Create, edit, publish and execute workflows |
| Operator | Execute, monitor, resolve approvals and reconcile unknown outcomes |
| Viewer | Read-only access to permitted records |

**Threats and controls**

| Threat | Control |
| --- | --- |
| Cross-tenant access | Verify JWT signature and audience and membership on the server; tenant-scoped keys; verify object access independently |
| Privilege escalation | Separate IAM roles, narrowly scoped `PassRole`, trusted ASL templates only, no user-supplied execution roles or resource ARNs |
| Credential exposure | KMS envelope encryption with authenticated data (encryption context) that names tenant and credential ID; scoped retrieval; log redaction; revoke and rotate |
| SSRF and redirects | Allowlisted domains. Resolve DNS once, reject loopback, private, link-local (including 169.254.x.x metadata), unique-local and carrier-grade NAT addresses, then connect to that exact IP while keeping Host and SNI. Repeat on every redirect (maximum 3), HTTPS only in the demo profile, bound response size. Include a DNS-rebinding fixture in tests |
| Webhook forgery and replay | Raw-body signature, time window, stable event IDs, conditional deduplication |
| Payload and expression abuse | Schema limits, bounded AST operations, no eval, no network or filesystem functions |
| Cost and resource abuse | Admission quotas, per-tenant run and task limits, throttling, bounded fan-out and attempts, emergency disable |
| Deployment compromise | Temporary CLI credentials, reviewed CDK diff, GitHub OIDC, least-privilege deploy role, pinned dependencies |
| Malicious executable code | Deferred. Safely running untrusted code is a separate security project |

**Credential protection.** Use one customer-managed KMS key per environment and established authenticated-encryption libraries. Generate a data key, encrypt the credential, protect the data key through KMS with the encryption context, and store the ciphertext and encrypted key in DynamoDB. Per-tenant KMS keys cost about $1 a month each and are out of scope. Never implement custom cryptographic primitives.

**IAM boundaries**

| Function | Permissions |
| --- | --- |
| Control API | Access authorized control-plane resources |
| Compiler | Read workflow artifacts, write compiled plans |
| Deployment handler | Manage only platform-owned state machines; pass only the preapproved execution role |
| Orchestrator | Update execution state and create outbox records |
| Relay | Publish to specifically authorized queues and buses |
| Workers | Read required artifacts and permitted credentials only |
| Realtime publisher | Read subscriptions and post connection messages |
| Recovery handler | Query and repair designated stale operations |

**Boundary and privacy.** In BYOC mode all sensitive resources stay in the deployment owner’s account. There is no author-owned telemetry collector and no secret forwarding by default. Artifact access is default-deny, S3 is private, and data is encrypted in transit and at rest. Retention and deletion are explicit policies. Test cross-tenant denials and revocation propagation.

**Security is built with each component (v1.2).** Authorization, IAM scoping and secret handling are acceptance criteria of the milestone that introduces the component. The final security milestone is an audit, not the first implementation (see the security gates in section 25).

- **Credential lifecycle.** Rotation creates a new credential version and keeps the old one valid for a short grace period. Revocation marks the credential, and workers check its status at the start of every attempt. Concurrent OAuth refresh is single-flight: the refresher takes a short conditional lease on the credential item, writes the new tokens with a version condition, and other callers re-read instead of refreshing.
- **WebSocket authorization.** Access is checked at subscribe time and again on connection refresh. A membership or role change deletes the affected subscription items and closes the connection.
- **Expressions.** Evaluation is bounded by step count, nesting depth and output size. Property access reads own properties only and rejects `__proto__`, `constructor` and `prototype`.
- **Outbound requests.** Besides DNS pinning and redirect checks, the connector strips or rejects caller-set `Host`, cloud metadata headers and, on a cross-origin redirect, `Authorization`.
- **Dependencies.** Pin versions, commit the lockfile, scan on every pull request and block releases on high-severity findings.

## 20 Reliability and operational runbooks

**Failure analysis**

| Failure or condition | Expected recovery and evidence |
| --- | --- |
| Duplicate trigger or command | Deduplication record and revision check; exactly one accepted logical start or transition |
| API crashes after accepting a request | The idempotency key retrieves the existing operation |
| Outbox relay crashes, or sends before marking | Sweep republishes; consumer deduplication prevents a second internal effect |
| Poison record in the Streams relay | Bisect, bounded retries, on-failure destination; sweep republishes later |
| Worker dies before or after its request | Lease expiry; retry a safe operation or reconcile an ambiguous one; the fence rejects a stale result |
| Parallel completion race | Conditional state commit and join counter; the successor is never dispatched twice |
| Poison SQS item | Partial batch failure, DLQ, inspect the reason, replay deliberately |
| External API returns 429 | Delayed retry with backoff; bounded concurrency |
| External side effect outcome unknown | UNKNOWN\_OUTCOME, reconciliation or manual review |
| Scheduler or timer missed | Indexed sweep finds the overdue intent; the generation check prevents an incorrect resume |
| Expired timer arrives after cancellation | Execution stays cancelled |
| Deploy or start response lost | Persisted operation ID; look up the deterministic resource or ARN and reconcile before retrying |
| Workflow edited during execution | Immutable version pinning |
| DynamoDB throttle | Bounded backoff with jitter; the queue backlog absorbs the burst; alarm and adjust quotas |
| Tenant capacity counter drift | Drift sweep recomputes `inFlight` and alarms on any correction |
| WebSocket or managed event loss | Catch up from durable history; reconcile with the authoritative source |
| Region outage | Single-region target accepts the outage; document a restore drill and retained backups; no automatic region failover |

**Retry and queue configuration.** Separate SQS delivery retries, task retry policy and external reconciliation. Use exponential backoff with jitter and bounded attempts. For SQS-triggered Lambda, set the visibility timeout to six times the function timeout plus the batching window, and enable partial batch responses. In FIFO command batches, stop after a failure in the affected group and report the unprocessed items.

**Runbooks to publish:** stuck executions, aged outbox, increasing DLQ depth, throttling, tenant capacity drift, secret rotation, unwanted spend (kill switch), unknown-outcome reconciliation, and rollback. Use health checks and documented manual redrive. Never redrive a non-idempotent external operation without verifying its prior outcome.

**Chaos experiments to record**

| Experiment | Expected behavior |
| --- | --- |
| Duplicate webhook delivered 10 times | One execution accepted for that event |
| Worker crashes before the API call | Task safely retried |
| Worker crashes after an idempotent operation | Recovered without a duplicate logical effect |
| Worker crashes after an ambiguous write | Execution requires reconciliation |
| Two parallel tasks finish together | Join schedules once |
| Outbox publisher crashes after sending | Duplicate command safely ignored |
| User goes offline during execution | UI catches up after reconnect |
| External service rate-limits workers | Delayed retry and bounded concurrency |
| Managed runtime notification omitted | Reconciliation repairs the projection |
| Invalid cross-tenant request | Access denied |

Record each experiment with execution logs, before and after states, and expected against observed outcomes.

**Additional chaos experiments (v1.2)**

| Failure scenario | Expected result |
| --- | --- |
| Capacity sweep races with an allocation | The guarded correction fails and retries; the tenant limit is never exceeded |
| Old worker returns after a newer attempt started | The stale result is stored as LATE\_RESULT and never applied |
| Timer fires after cancellation | The generation check ignores it |
| AWS publication response is lost | The retry adopts the deployment by name and artifact hash |
| Two users publish at the same time | One conditional create wins; version integrity holds |
| Cancel arrives while an attempt is UNKNOWN\_OUTCOME | The execution moves to RECONCILIATION\_REQUIRED, then completes the cancel |

For every experiment record the initial state, the injected fault, the expected outcome, the actual outcome, the recovery latency, the relevant logs and a pass or fail result.

## 21 Verification and acceptance criteria

The project is credible only if its claims are testable. Every guarantee in this specification maps to an automated test, a fault-injection experiment or a recorded benchmark.

**Acceptance criteria**

| Area | Criterion | Evidence |
| --- | --- | --- |
| Compiler | Valid graphs compile deterministically; invalid graphs return stable diagnostic codes with node and port locations; edges crossing region boundaries return `E-STRUCT-001` | Golden files, property tests (fast-check) |
| Typing | Unknown ports compile with `W-TYPE-UNKNOWN`; declared output schemas are enforced at runtime as `SCHEMA_VIOLATION` | Unit and integration tests |
| Expressions | One shared evaluator package gives identical results in Studio, native workers and the managed evaluator Lambda; no eval; bounded AST operations | Differential test corpus run against all three hosts |
| Reducer | Every transition in section 14 is covered; invalid transitions are rejected; replay of the event log reproduces the state | Table-driven tests, replay test |
| Idempotency | A duplicate webhook, command or outbox send produces exactly one logical effect | Chaos experiments (section 20) |
| Leases and fencing | A stale attempt result is recorded as LATE\_RESULT and never advances the run | Fault injection |
| Timers | A stale or duplicate timer never resumes a run; a missed timer is found by the sweep | Generation tests, sweep test |
| Capacity | Tenant `inFlight` never exceeds the policy limit; drift is corrected and alarmed | Concurrency test, drift fixture |
| Security | Cross-tenant requests are denied; the SSRF suite (private ranges, metadata address, redirects, DNS rebinding) is blocked; no credentials in logs | Security test suite, log scan |
| Realtime | Reconnect catches up without gaps or duplicates | Playwright test with a forced disconnect |
| Runtime parity | The same workflow gives equivalent normalized outputs and terminal states on both backends | Parity suite |
| Cost | Cost per successful run is measured under the benchmark profile | k6 results and billing export |
| Deployment | Fresh-account deploy and teardown complete with the cleanup script reporting every remaining resource | Recorded run |

**Test strategy**

| Layer | Tools | Focus |
| --- | --- | --- |
| Unit | Vitest | Compiler passes, reducer, expression evaluator, policy checks |
| Property | fast-check | Graph generators, reducer invariants, evaluator determinism |
| Contract | Vitest, JSON Schema | Connector SDK, event envelopes, REST responses |
| Integration | Vitest against local emulation and a sandbox AWS account | DynamoDB transactions, SQS and Streams behavior, outbox relay |
| End to end | Playwright | Authoring, publish, run, live graph, approval, reconnect |
| Load | k6 | Admission, queue backlog, tenant fairness, cost model |
| Fault injection | Scripted experiments | Section 20 chaos table |

**Benchmark method.** Define the workloads before measuring: a short linear flow, a wide parallel fan-out, a map over a large list, a long wait, and a failing connector. For each runtime, record start latency, end-to-end latency, per-transition cost, recovery time after injected faults and operational complexity. Publish raw results with the configuration, region, date and the policy profile in use. Report limits honestly, including cases where Step Functions wins.

**Benchmark workloads and reporting (v1.2).** Run eight workloads: a short sequential flow, a wide parallel flow, a nested conditional flow, a bounded map, a long-duration wait, a retry-heavy flow, a failure-recovery run, and a multi-tenant contention run.

| Category | Measurements |
| --- | --- |
| Latency | P50, P95, P99 |
| Throughput | Executions and transitions per second |
| Reliability | Completion, failure and recovery rates |
| Recovery | Time to recover from each injected fault |
| Persistence | Read and write consumption, transaction conflicts |
| Compute | Lambda duration and invocation count |
| Cost | Estimated per execution and measured campaign cost from billing data |
| Frontend | Frame time, memory, interaction latency |

Separate three columns in every results table: design targets, measured results and stretch targets. Never present an untested scalability claim as achieved performance, and label estimated per-execution cost separately from aggregated AWS billing data.

**Engineering hypotheses (v1.3).** The native runtime is a structured investigation. Results are accepted whether or not they favour the custom engine.

| Hypothesis | Validation method |
| --- | --- |
| Native orchestration may be cheaper for certain short workflows | Cost comparison from billing data |
| Native orchestration may provide more granular execution control | Capability comparison |
| Managed orchestration may need less operational effort | Operational complexity evaluation |
| The shared IR provides meaningful runtime portability | Compiler and parity tests |
| Native execution can recover from defined worker failures | Chaos experiments |
| Different runtimes may perform better under different workloads | Latency and throughput benchmarks |

**Total engineering trade-off (v1.3).** Compare more than raw performance.

| Metric | Step Functions | Native runtime |
| --- | --- | --- |
| Execution latency | Measure | Measure |
| Throughput | Measure | Measure |
| Cost per 1,000 executions | Measure | Measure |
| Failure recovery time | Measure | Measure |
| Execution control | Evaluate | Evaluate |
| Implementation effort (hours spent) | Record | Record |
| Operational burden | Evaluate | Evaluate |
| Debugging capabilities | Evaluate | Evaluate |
| Infrastructure complexity | Evaluate | Evaluate |
| Correctness test requirements | Record | Record |

The final report explains when to choose each runtime.

## 22 Bring-your-own-cloud deployment

In v1.1 the BYOC story is deliberately reduced to what a solo builder can finish and prove: a documented `cdk deploy` and `cdk destroy` into the reader’s own AWS account, a cleanup script and a recorded demo. A guided setup CLI is a stretch goal (M10).

**Deployment model.** The reader deploys one CDK app into their own account and region. All sensitive resources (tables, buckets, the KMS key, credentials, execution data) stay in that account. There is no author-owned control plane, telemetry collector or secret forwarding.

**Prerequisites**

- An AWS account with administrator access for the initial deploy, Node.js and pnpm, and AWS CDK bootstrapped in the target region.
- A billing alarm and an AWS Budget configured before the first deploy. Budgets alert but do not stop spend.
- A verified region that offers every service used (Step Functions, Scheduler, API Gateway WebSocket, Cognito).

**Lambda quota preflight.** New accounts often have a low concurrent-execution quota. The preflight script reads the account’s Lambda concurrency quota. If the quota is below the required threshold, the stack deploys with `useReservedConcurrency=false`. Capacity is then bounded only by event-source `maximumConcurrency` and the per-tenant counter (section 14), and the README states the lower isolation guarantee.

**Scripts**

| Script | Purpose |
| --- | --- |
| `scripts/preflight` | Check credentials, region, CDK bootstrap, Lambda quota, service availability, budget alarm |
| `scripts/deploy` | Run the CDK diff, require confirmation, deploy, print the Studio URL and a seeded sandbox login |
| `scripts/seed` | Create the demo organization, sample workflows and mock connectors |
| `scripts/cleanup` | Empty S3 buckets, delete schedules and queues’ residual messages, destroy the stack, then list any remaining tagged resources |

All resources carry a `platform:stack` tag so the cleanup script can inventory what remains. Zero residual charge is not promised: the report lists retained resources, shared CDK bootstrap resources and deletions still pending. Retain-on-delete is off for the demo stack and on for production-like stacks.

**Access and trust.** Deployment uses temporary credentials. GitHub Actions uses OIDC with a least-privilege role, never long-lived keys. Review the `cdk diff` before every deploy. The stack creates its own execution roles and never accepts user-supplied role ARNs.

**Demo packaging.** Record a short video covering a fresh deploy, a sample workflow run on each backend, a forced failure and recovery, and teardown with the cleanup report. A reader who does not deploy can still see end-to-end evidence.

**Stretch (M10).** A setup CLI that automates preflight, parameter prompts and the first-run seed. It is not required for any acceptance criterion.

**Deployment modes (v1.2)**

| Mode | Frontend | Backend | Infrastructure |
| --- | --- | --- | --- |
| Local | Localhost | Local API | Local adapters and emulators |
| AWS Sandbox | Localhost | AWS Lambda | The tester’s own AWS account |
| Hosted Demo | Hosted Next.js | AWS Lambda | The author’s restricted demo account |
| Benchmark | Local or hosted | AWS Lambda | A temporary benchmark environment |

**Deployment verification steps.** The BYOC guide specifies, in order: prerequisites and permissions, AWS account and region verification, service quota checks, CDK deployment, generated environment configuration, seed data, smoke tests, runtime verification (one sample workflow on each backend), safe teardown, and a remaining-resource inventory.

**Idle cost.** Serverless does not mean zero idle cost. The scheduled recovery sweeps (the 1-minute dispatch sweep and the 5-minute capacity sweep, plus the outbox and timer sweeps) invoke Lambda and read indexes even when no workflow runs. The customer-managed KMS key, log storage, DynamoDB and S3 storage also continue to bill. The demo stack can disable the sweep schedules when idle, and the documentation reports a measured idle cost after M8.

## 23 Deployment lifecycle and local development

**Environments**

| Environment | Purpose | Notes |
| --- | --- | --- |
| Local | Day-to-day development | Emulated or sandbox-backed services; fast feedback |
| Dev | Shared integration in a real AWS account | Benchmark profile off; low quotas |
| Demo | Public sandbox | Public-demo policy profile; strict quotas and seven-day retention |
| Benchmark | Measurement runs | Benchmark policy profile; torn down after each campaign |

**CI/CD pipeline.** On every pull request: install with pnpm, lint, type-check, unit and property tests, build affected packages through Turborepo, synthesize CDK and post the diff. On merge to main: deploy to dev through GitHub OIDC, run integration and end-to-end tests, and deploy to demo only after they pass. Pin dependencies and use a lockfile. Run a dependency audit as a non-blocking check, with high-severity findings blocking release.

**Infrastructure as code.** AWS CDK in TypeScript with one stack per concern: data (tables, buckets, KMS), messaging (queues, buses, schedules), compute (Lambda functions, event sources), API (HTTP and WebSocket), auth (Cognito), observability (dashboards, alarms) and managed runtime (Step Functions roles and templates). Stateful resources have retention and removal policies reviewed explicitly.

**Versioned data migrations.** DynamoDB schema changes are additive. Items carry a `schemaVersion`. Migrations are idempotent scripts run by a dedicated migration function and recorded in a migrations table. Never rewrite execution history in place.

**Rollback.** Application rollback is a redeploy of the previous artifact. Published workflow versions are immutable, so rolling back a code change never alters running executions. Run a restore drill from point-in-time recovery at least once and record it.

**Local development mode**

- Run the Studio with Next.js against a local API. DynamoDB, SQS and S3 use emulators or a personal sandbox stack, chosen per developer.
- The native runtime reducer and expression evaluator are pure packages, so most logic is tested without any cloud service.
- A local “inline runner” executes a compiled plan with in-memory queues for fast authoring feedback. It is not a substitute for the integration tests.
- Mock connectors (HTTP echo, delayed response, flaky, non-idempotent order API) are provided so every failure path can be exercised locally.

**Sandbox commands**

| Command | Effect |
| --- | --- |
| `pnpm dev` | Start Studio and the local API |
| `pnpm test` | Unit, property and contract tests |
| `pnpm test:int` | Integration tests against the sandbox stack |
| `pnpm e2e` | Playwright end-to-end suite |
| `pnpm cdk:diff` | Synthesize and show infrastructure changes |
| `pnpm chaos <name>` | Run one recorded fault-injection experiment |
| `pnpm bench <workload>` | Run a benchmark workload under the benchmark profile |

## 24 Cost controls and policy profiles

The platform must be safe to leave running on a limited credit balance. Cost control is a design requirement, not an afterthought.

**Two policy profiles**

| Setting | Benchmark profile | Public demo profile |
| --- | --- | --- |
| Purpose | Fair runtime measurements | Safe public sandbox |
| Who can run | Owner only | Rate-limited sign-ups |
| Concurrent executions per tenant | Raised for load tests | Low (for example 2) |
| Tasks per execution | Raised | Small cap |
| Fan-out and map size | Large, bounded | Small cap |
| Payload size | Realistic | Small cap |
| Outbound destinations | Mock connectors and allowlist | Allowlist only, HTTPS only |
| Artifact retention | Short | Seven days |
| Spend alarm and kill switch | Armed | Armed with a lower threshold |

Switching profile is a configuration change recorded in the deployment, and every benchmark result states the profile in use.

**Credit guardrails ($150 balance)**

- Check the credit’s coverage and expiry. Credits may not cover every service, and Budgets alert but never stop spend.
- Create an AWS Budget with alerts at 25, 50 and 80 percent, plus a billing alarm, before the first deploy.
- Use DynamoDB on-demand, Lambda with modest memory, and short log retention. Avoid always-on resources (NAT gateways, provisioned throughput, idle instances).
- Implement a kill switch: a flag that makes admission reject new executions and disables the schedulers, plus a documented teardown command.
- Run benchmarks in bounded campaigns, record spend before and after, and tear down afterwards.
- Tag every resource so Cost Explorer can attribute spend per concern.

**Cost illustration.** Step Functions Standard charges per state transition. At the published rate of $0.025 per 1,000 transitions, a 8-transition run costs about $0.20 per 1,000 runs, which is why a runtime comparison uses cost per successful run measured from the real billing export, not an estimate. The native runtime has different cost drivers: DynamoDB write units, SQS requests and Lambda duration. Compare them with measured numbers under the same workload.

**Cost model fields recorded per run:** transitions or task attempts, Lambda duration and memory, DynamoDB read and write units, SQS requests, S3 requests and bytes, and data transfer.

**Operational controls**

| Control | Mechanism |
| --- | --- |
| Admission quota | Per-tenant concurrent executions and daily run count |
| Tenant capacity counter | `inFlight` item with drift sweep (section 14) |
| Worker bounds | Event-source `maximumConcurrency` per queue |
| Fan-out limits | Maximum map items and parallel branches per policy |
| Retry bounds | Maximum attempts and backoff caps |
| Emergency stop | Kill switch flag checked at admission and by workers |

## 25 Repository structure and milestones

**Monorepo layout (pnpm workspaces, Turborepo)**

```
apps/
  studio/            Next.js visual editor and execution explorer
  api/               tRPC control API (Lambda)
packages/
  graph-model/       workflow graph types and validation
  compiler/          passes, diagnostics, IR
  ir/                runtime-independent block-structured IR
  expressions/       parser, type checker, evaluator (shared)
  reducer/           pure execution state machine
  connector-sdk/     connector contract, test kit, mock connectors
  backend-managed/   IR to ASL lowering, evaluator Lambda client
  backend-native/    command handlers, leases, timers, capacity
  events/            EventEnvelope, schemas, outbox helpers
  policy/            policy profiles, quotas
  observability/     logging, tracing, metrics helpers
  testkit/           generators, fixtures, chaos helpers
infra/
  cdk/               stacks per concern
scripts/             preflight, deploy, seed, cleanup, chaos, bench
docs/                specification, ADRs, runbooks, benchmark reports
```

Dependency rule: `reducer`, `expressions`, `ir` and `graph-model` are pure and never import AWS SDKs. Infrastructure access lives only in the `backend-*`, `events` and `api` packages.

**Milestones (M0 to M10).** The order is managed runtime first, so that a usable platform exists by M5 even if the experimental runtime takes longer than planned. M1 includes a short time-boxed spike that runs the IR through the pure reducer in memory, to confirm the IR is runtime-independent before it is frozen. Durations assume roughly 15 to 20 hours per week and are my estimate; replace them with your own available hours.

| Milestone | Scope | Exit criteria | Weeks |
| --- | --- | --- | --- |
| M0 Foundation | Monorepo, CDK stacks, Next.js and tRPC API skeletons, CI, per-function IAM, preflight script | A fresh clone deploys an empty stack and passes CI | 2 to 3 |
| M1 Language, graph model and IR | Graph types, validation passes, block-structured IR, diagnostics, typing with `unknown`, expression semantics; a time-boxed spike runs the IR through the pure reducer in memory | Valid and invalid corpora pass; `E-STRUCT-001` and `W-TYPE-UNKNOWN` covered; the spike runs a sequence, a choice and a parallel block | 4 to 5 |
| M2 Step Functions compiler and thin flow | IR to ASL, evaluator Lambda, deployment handler, mock connector, webhook and manual triggers, minimal run viewer | A workflow runs end to end on Step Functions; the lost-response publication test passes | 3 to 4 |
| M3 Studio and publishing | Canvas, node inspector, expression editor, diagnostics, publish and version flow, auth and RBAC | Author, publish and run a workflow from the browser | 5 to 6 |
| M4 Connectors and credentials | Connector SDK, credential lifecycle, HTTP and starter connectors, approvals | Credential and SSRF suites pass; an approval survives a long wait | 3 to 4 |
| M5 Explorer and realtime | Execution explorer, observability, WebSocket subscriptions, snapshots, timeline, artifact inspector | Reconnect catch-up test passes; a usable platform demo is recorded | 3 to 4 |
| M6 Experimental native runtime | Reducer, FIFO commands, outbox, leases and fencing, durable timers, capacity counter, retries, bounded parallelism | Required experimental capabilities pass; the replay test passes | 7 to 9 |
| M7 Failure recovery and parity | Recovery sweeps, UNKNOWN\_OUTCOME handling, chaos experiments, parity suite across both runtimes | Chaos experiments recorded; parity suite passes on a defined workflow set | 3 to 4 |
| M8 Security audit and benchmarks | Security audit, load and failure benchmarks, cost comparison, hypotheses report | Raw results, hypotheses answered honestly, a runtime selection guide | 3 to 4 |
| M9 Delivery | BYOC scripts, cleanup report, demo video, documentation, ADRs | Fresh-account deploy and teardown recorded | 2 to 3 |
| M10 Stretch | Setup CLI, collaborative editing (Yjs), extra connectors, fairness scheduling | Optional | open |

The ranges above sum to 35 to 46 weeks for M0 to M9. This is longer than the v1.2 plan because the native runtime no longer overlaps the managed work. Plan on about 38 to 44 weeks at 15 to 20 hours a week. Cut scope from the experimental runtime first (M6 and M7 capabilities beyond the required list) and from M5 polish, never from the managed path (M1 to M5) or the M8 audit.

**Security and test gates by milestone (v1.2).** Security is built in the milestone that introduces each capability. M7 is the final audit.

| Milestone | Gates introduced |
| --- | --- |
| M0 | Tenant-scoped repository interface from the first table access; per-function IAM roles in the first CDK stack; no secrets or payloads in logs; dependency scanning in CI |
| M1 | Input size and depth limits in the parser; bounded expression evaluation |
| M2 | Restricted `PassRole`; trusted ASL templates only; least-privilege deployment role; deployment protocol tests |
| M3 | Authorization on every route; RBAC and cross-tenant denial tests; Cognito token verification |
| M4 | Connector SDK with no access to raw credentials; SSRF guard and DNS-rebinding fixture with the first outbound HTTP connector; credential rotation, revocation and single-flight OAuth refresh |
| M5 | WebSocket subscription authorization and revocation; signed artifact URLs and redaction |
| M6 | Fencing and stale-result tests; capacity race test; credential status check per attempt |
| M7 | Chaos experiments recorded with the fields in section 20 |
| M8 | Full audit: end-to-end cross-tenant pass, KMS flow review, IAM review, dependency scan gate; kill-switch test under load; policy profile enforcement |
| M9 | Clean-account deploy with the least-privilege deploy role; teardown inventory |

**Milestone record.** Each milestone note lists its deliverables, architecture decisions, dependencies, automated tests, measurable exit criteria and demonstrable evidence.

**Working agreements.** Every milestone ends with a tagged release, updated ADRs and a short written note of what was measured. Keep a running evidence folder: test reports, chaos logs and benchmark exports, so the portfolio story is backed by artifacts.

## 26 Decision register, portfolio evidence and open decisions

**Architecture decision records**

| ADR | Decision | Rationale and trade-off |
| --- | --- | --- |
| 001 | Serverless, AWS-native stack | Matches the target skills; accepts AWS lock-in, mitigated by runtime-independent IR |
| 002 | Dual runtime behind one IR | Enables a fair comparison; costs a second backend and a parity suite |
| 003 | Single owner per execution | Removes split-brain; the router pins the runtime at start |
| 004 | Managed runtime first, experimental native runtime second (supersedes the native-first revision) | A usable platform exists by M5 even if the experimental runtime takes longer; the native engine is still the riskiest part, so M1 includes an in-memory reducer spike to keep the IR runtime-independent |
| 005 | Block-structured IR with containers and regions | Removes ambiguous joins and makes both backends simpler; rejects arbitrary cross-region edges (`E-STRUCT-001`) |
| 006 | Gradual typing with runtime schema enforcement | Keeps authoring flexible; unknown types warn, declared output schemas fail closed |
| 007 | No expression lowering to ASL in v1 | One evaluator package everywhere; accepts an evaluator Lambda hop in managed mode |
| 008 | DynamoDB on-demand with transactional outbox | Atomic state and intent; accepts the 100-item and 4 MB transaction limits and at-least-once publication |
| 009 | FIFO command queue with MessageGroupId per execution | Per-run ordering; the persisted deduplication record is the authority, not the 5-minute FIFO window |
| 010 | Event-source `maximumConcurrency` and a per-tenant counter | Avoids reserved-concurrency quota limits and permit records; counter drift is corrected only by a version-guarded sweep and alarmed |
| 011 | Reduced BYOC (deploy, destroy, cleanup, recorded demo) | Finishable by one person; the setup CLI is a stretch goal |

**Additional decision records (v1.2)**

| ADR | Decision | Rationale and trade-off |
| --- | --- | --- |
| 012 | Immutable runtime deployment bindings | Each execution references one deployment record per backend; same-version comparison needs no migration; costs a publication protocol |
| 013 | External side-effect reconciliation | Effect types (read, idempotent write, ambiguous) drive retry; ambiguous outcomes become UNKNOWN\_OUTCOME; honest about exactly-once limits and needs an operator workflow |
| 014 | Durable timers through EventBridge Scheduler | Deterministic one-time schedules plus a generation check and a sweep; avoids delayed FIFO messages; accepts minute-level precision |
| 015 | Tenant isolation strategy | Shared tables with tenant-prefixed keys, repository-level scoping and per-function IAM; cheaper than per-tenant tables or accounts; needs rigorous cross-tenant tests |
| 016 | Runtime parity semantics | Parity on normalized outputs, branch decisions and error classes, not internals; keeps the comparison fair while recovery and cancellation differ |

| ADR | Decision | Rationale and trade-off |
| --- | --- | --- |
| 017 | Build versus buy strategy | Build the editor, compiler, language and connector framework; use managed services for identity, queues, scheduling, storage and observability; see the table in section 05 |
| 018 | Step Functions as the default managed backend | Reduces operational responsibility for production-oriented, demo and long-running workloads; accepts ASL limits and AWS lock-in |
| 019 | Native runtime as a bounded engineering experiment | Opt-in and scoped to the required experimental capabilities; the experiment can be cut without losing the platform |
| 020 | Evidence-based runtime selection | The decision of when to use each runtime comes from the M8 benchmarks, hypotheses and effort records, whichever way they point |

| ADR | Decision | Rationale and trade-off |
| --- | --- | --- |
| 021 | tRPC for the Studio API, no NestJS | The only first-party client is the Next.js Studio, so shared types remove codegen and drift, cold starts are smaller, and there is less boilerplate. Webhooks and OAuth callbacks stay plain HTTP. Cost: no built-in OpenAPI or versioned public REST in v1, and structure comes from the layering rule instead of a framework |

Every ADR file in the repository states the context, the alternatives considered, the decision, the rationale and the consequences.

**Portfolio evidence.** The repository should let a reviewer verify claims quickly:

- A README with the architecture diagram, a two-minute demo video and a link to this specification.
- A published benchmark report with raw data, methodology and an honest discussion of when each runtime wins.
- The chaos experiment log (section 20) with before and after states.
- ADRs for each decision above, with the alternatives considered.
- CI badges, a visible test pyramid and a coverage report for the pure packages.
- A short write-up of the hardest bugs found, such as a race in join counting or a stale timer, and how the reducer tests caught them.

**Demo script.** (1) Author a workflow with a parallel branch, a retry and an approval. (2) Publish and run on the native backend and watch the live graph. (3) Kill a worker mid-run and show lease recovery. (4) Replay a duplicate webhook. (5) Run the same workflow on Step Functions and compare the normalized timeline and cost. (6) Show an UNKNOWN\_OUTCOME and reconcile it as an operator. (7) Tear everything down with the cleanup report.

**Open decisions**

| Decision | Options | When to decide |
| --- | --- | --- |
| Studio state library details | Zustand slices versus a command-pattern store with undo | Start of M3 |
| Expression language surface | JSONata-like versus a custom grammar | Before M1 exit |
| Collaborative editing | Skip, or Yjs presence only, or full CRDT | After M5, only if time remains |
| Additional connectors | Slack, email, a database | After M8 |
| Multi-region | Out of scope; document a restore drill instead | Not planned |
| Untrusted code execution | Deferred; separate security project | Not planned |

## Appendix: what changed from v1.0

This version keeps every section of v1.0 and integrates the corrections below. Nothing was removed except the items listed under scope reductions.

| Area | v1.0 | v1.1 |
| --- | --- | --- |
| IR | Graph-like with a Join instruction | Block-structured: containers (parallel, choice, map) with regions; no Join; `E-STRUCT-001` for edges crossing regions |
| Typing | Strict static typing implied | Gradual typing with `unknown` ports, `W-TYPE-UNKNOWN`, and runtime `SCHEMA_VIOLATION` for declared output schemas |
| Expressions in managed mode | Lowered to ASL where possible | Not lowered in v1; a shared evaluator Lambda runs the one evaluator package |
| State machines | Main paths defined | Complete transition tables, including task CANCELLED and WAITING, exits from UNKNOWN\_OUTCOME and RECONCILIATION\_REQUIRED, and attempt LATE\_RESULT |
| Concurrency | Reserved concurrency and permit records | Event-source `maximumConcurrency`, per-tenant `inFlight` counter item with a 5-minute drift sweep, 1-minute dispatch sweep for READY tasks |
| Policy | One configuration | Two profiles: benchmark and public demo |
| Streams relay | Basic relay | Bisect on error, bounded retries, on-failure destination, sparse-index recovery sweep |
| SSRF | Allowlist and private range blocking | Plus DNS pinning to the resolved IP, per-redirect checks and a DNS-rebinding fixture |
| KMS | Per-tenant key idea | One key per environment with encryption context; per-tenant keys out of scope |
| Heartbeats and long tasks | Heartbeats | No heartbeats in v1; tasks over 15 minutes are unsupported natively |
| BYOC | Full installer experience | Reduced: deploy, destroy, cleanup script, Lambda quota preflight, recorded demo; setup CLI is stretch (M10) |
| Build order | Managed backend first (ADR-004) | Native runtime first with an M0 thin slice (ADR-004 revised) |
| Milestones | Single phase list | M0 to M10 with exit criteria and duration estimates |
| Cost | Qualitative | Credit guardrails for a $150 balance, kill switch, cost-per-run measurement |

**Scope reductions.** Collaborative editing is stretch, the setup CLI is stretch, multi-region failover and untrusted code execution are excluded, and public sign-up sandbox traffic is limited by the demo profile.

**Facts to re-verify before building.** AWS limits change. Re-check these against current documentation at the start of M0: DynamoDB transaction limits (100 items, 4 MB), Streams retention (24 hours), Scheduler precision, API Gateway WebSocket connection limits, Step Functions Standard history and payload limits, SQS visibility and FIFO deduplication behavior, new-account Lambda quotas, and current service prices.

**Changes in v1.2.** This version freezes the design after resolving the ambiguities found in a second review.

| Area | v1.2 change |
| --- | --- |
| Architecture | Nine architectural invariants and a state ownership table (section 05) |
| Compiler | Scoping and access rules, stage contracts, IR contract additions, worked example and supported type subset (sections 09 and 10) |
| Native engine | Deterministic reducer contract, three state machines with distinct owners (section 13) |
| State machines | CANCELLING and FAILING states, VOIDED attempts, command applicability classes (section 14) |
| Capacity | Version-guarded drift sweep replaces blind recomputation; four concurrency boundaries; scheduling algorithms (section 14) |
| Runtimes | Capability matrix, parity definition, deployment binding and publication protocol (sections 12 and 13) |
| Events | Message classes, replay contract, artifact immutability (section 16) |
| Timers | EventBridge Scheduler only, cleanup and missed-timer recovery (section 17) |
| Frontend | State interaction table and measurable design targets (section 07) |
| Security | Built per milestone, credential lifecycle, WebSocket revocation, bounded expressions (sections 19 and 25) |
| Reliability | Six additional chaos experiments with recorded fields (section 20) |
| Benchmarks | Eight workloads, metric categories, targets separated from results (section 21) |
| BYOC | Deployment modes, no zero-charge promise, idle cost, verification steps (section 22) |
| Roadmap | Milestone references corrected, security gates per milestone, ADR-012 to ADR-016 (sections 25 and 26) |

**Not added, by decision.** AI agents, Kubernetes, large connector catalogues, multi-region infrastructure and additional execution backends stay out of scope. The specification is frozen after v1.3 and implementation begins at M0.

**Changes in v1.3.** This version changes strategy and positioning, not the engineering detail of v1.2, which stays in full.

| Area | v1.3 change |
| --- | --- |
| Positioning | Step Functions is the default, production-oriented backend; the native runtime is an opt-in engineering experiment (sections 01, 12, 13) |
| Priorities | New Experimental label; EX-02 and EX-08 re-labelled (sections 01 and 04) |
| Architecture | Build-versus-buy table and a qualitative comparison with Inngest, Temporal and custom orchestration (section 05) |
| Managed runtime | Default-runtime statement, managed-path concurrency controls, retry rules for non-idempotent connectors (section 12) |
| Native runtime | Research objective and required capability list (section 13) |
| Verification | Six engineering hypotheses and a total engineering trade-off table (section 21) |
| Roadmap | Managed-first milestones M0 to M10, longer 35 to 46 week range, in-memory reducer spike in M1, security gates remapped (section 25) |
| Decisions | ADR-004 superseded; ADR-017 to ADR-020 added (section 26) |
| Scope | Non-goals added to section 01 |

The v1.2 correctness fixes remain requirements for the experimental runtime: capacity guarding, state transitions, deployment pinning, event sequencing and non-idempotent retry semantics.

**Technical correctness amendment A1.** Eight correctness issues found after v1.3. They change no features. Each is resolved below and proved by the listed test. Where this amendment conflicts with earlier text, this amendment wins.

| # | Issue | Resolution | Acceptance test |
| --- | --- | --- | --- |
| 1 | Capacity recomputed from an eventually consistent index | Each dispatched attempt owns a reservation record `TENANT#id / RESERVATION#attemptId`. Dispatch is one transaction that checks `inFlight < limit`, increments the counter, creates the reservation (condition: not exists) and writes the outbox item. Release is idempotent by reservation ID: a conditional status change to RELEASED plus the decrement, in one transaction. An index only finds candidate stale reservations. Each candidate is verified by a strongly consistent read of the reservation and attempt, then released individually. The counter is never recomputed from index results | Race test: more concurrent dispatches than the limit never exceed it. Delay-the-index test: a reservation missing from the index is not lost. Double release changes the counter once |
| 2 | Two overlapping execution state tables | One execution machine: REQUESTED, QUEUED, RUNNING, WAITING, FAILING, CANCELLING, RECONCILIATION\_REQUIRED, and terminal SUCCEEDED, FAILED, CANCELLED. `CANCEL_REQUESTED` and a direct RUNNING to FAILED are removed. RECONCILIATION\_REQUIRED stores a continuation (RUNNING, CANCELLING or FAILING) and returns only to it. Execution, task instance and worker attempt remain three separate machines | Transition table is the single source for the reducer and its tests. An operator resolving an unknown outcome during CANCELLING ends in CANCELLED, never RUNNING. Property test over random event orders |
| 3 | Mutable references could change code mid-execution | One logical state machine per workflow with numbered immutable versions. A deployment record stores workflow version ID, deployment ID, compiler version, artifact checksum, Step Functions version ARN and qualified Lambda version ARNs. Aliases are never execution references. A lost publish response is reconciled by listing versions and matching the artifact hash carried in the version description. The native runtime stores an immutable plan with the same hash | Publish connector v2 mid-execution: the running execution still invokes v1. Lost-response test yields exactly one ACTIVE deployment per version and hash |
| 4 | `MaxConcurrency` was assigned to Parallel states | Limits are separate: execution admission by tenant reservation; Map concurrency by `MaxConcurrency`; Parallel by a compiler branch-count limit; connector concurrency by shared admission controls and reserved Lambda concurrency; account quotas by the preflight; start rate by router throttling. Start rate and concurrent capacity are different measures and are never summed. Admission is acquired before starting an execution, and an uncertain start response is reconciled before any release | Compiler rejects a Parallel above the branch limit. Load test with many tenants and branches stays under the connector limit. Uncertain start response neither double-allocates nor releases early |
| 5 | Retry safety not fully defined | Use the decision matrix below. Every attempt of one logical operation shares one stable operation key. Whether a provider honours idempotency keys is recorded per connector. Exactly-once external effects are never claimed | Crash after the external call but before the result is recorded: the attempt ends UNKNOWN\_OUTCOME and nothing is retried automatically |
| 6 | Managed recovery after an unknown outcome undefined | First implementation uses terminate and reconcile: the managed execution stops with the uncertain outcome recorded, an authorized operator decides with evidence, and a recovery is a new execution of the same pinned version linked by `recoveryOf`. Settled non-idempotent tasks are supplied as pre-resolved results so they are not repeated. The mechanism is detailed at M4. The native runtime may suspend and resume. The capability matrix states this difference, and parity tests do not require identical recovery controls | Managed unknown-outcome test: no automatic retry, recovery execution links to the original and does not repeat a settled non-idempotent task |
| 7 | One revision can produce several events | Event identity is `executionRevision:eventOrdinal` (for example 12:001, 12:002), unique per execution and totally ordered. The WebSocket cursor and replay use this pair. Events are classed as state-transition (rebuild state), audit (operator and management actions), diagnostic (stale results, rejected commands) and telemetry (not part of replay). Replay rebuilds state from state-transition events only and never calls a connector or sends a message | A transition that emits four events yields four distinct ordered IDs. Reconnect with a cursor in the middle of a revision returns no duplicates or gaps. Replay with all external clients stubbed makes zero calls |
| 8 | Optional runtime still provisioned for everyone | Two CDK presets. Managed (default): Studio, API, Cognito, compiler, DynamoDB, S3 and Step Functions, with no native queues, orchestrator, recovery sweeps or benchmark stacks. Experimental: managed plus the native queues, orchestrator, recovery and capacity jobs and the comparative benchmarks. The native runtime lives in its own stack. BYOC verification, cost reports and the demonstration run per preset. These are project scripts built on CDK configuration | Managed preset deploys and runs a workflow end to end with zero native resources. A cost report lists no native resources under the managed preset |

**Retry decision matrix (issue 5).**

| Outcome | Behaviour |
| --- | --- |
| Operation provably never started | Safe to retry |
| Read-only operation failed | Retry per policy |
| Idempotent write failed | Retry with the same operation key |
| Non-idempotent write failed definitively with no effect | Retry only if the connector explicitly permits it |
| Outcome cannot be determined | UNKNOWN\_OUTCOME; no automatic retry |
| Operator verifies the operation succeeded | Record evidence and resolve as succeeded |
| Operator verifies the operation did not happen | Allow a controlled retry |

**Invariants to prove.** No internal transition is accepted twice. No dispatch exceeds logical capacity. A stale worker never advances state. An execution never silently changes implementation version. An ambiguous external operation is never retried automatically. Replay never causes an external effect. The platform works normally with the experimental runtime absent. Logical capacity is not the same as running invocations: an expired lease releases logical capacity once its fence is invalidated, a late worker result is rejected, and any physical overlap is bounded by reserved concurrency and recorded as a metric.

**Resolve before.** Deployment versioning and managed concurrency before M2. Side-effect policy before the first non-idempotent connector (M2 to M4). Managed reconciliation before M4 closes. Event identity before M5. Preset isolation at M0 and again at M6. Capacity reservations and the consolidated state tables before M6.

**Amendment A2: API framework.** NestJS is replaced by tRPC for the Studio-facing API (ADR-021). Runtime, worker, evaluator, timer and WebSocket handlers remain plain TypeScript handlers on shared packages. Cold-start budget: if the API Lambda’s p95 cold start exceeds about one second after bundling, replace the tRPC adapter with a lighter handler layer. The services do not change. Add an automated check in CI that handlers import no AWS SDK code and services import no HTTP code.
