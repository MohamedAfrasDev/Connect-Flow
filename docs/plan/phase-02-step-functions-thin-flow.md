# Phase M2: Step Functions Compiler and Thin Flow

**Weeks:** 3 to 4 (cumulative 9 to 12) · **Spec:** §08 (API), §12 (managed backend), §16 (outbox, queues), §17 (webhook flow, idempotency), §18 (managed reconciliation), A1 #3 and #4, §25 (M2 row and gates) · **Back to:** [master plan](README.md)

## 1. Goal and exit criteria

The first end-to-end slice on real AWS: a workflow described as JSON is compiled to ASL, deployed as an immutable Step Functions version through a crash-safe publication protocol, started by a manual or webhook trigger, executed through trusted Lambda connectors, and visible in a minimal run viewer. No Studio authoring yet (that is M3), so workflows enter through the API and fixtures.

**Exit (spec):** a workflow runs end to end on Step Functions; the lost-response publication test passes.

## 2. Scope in

`backend-managed` (IR to ASL, deployment protocol), the evaluator Lambda, the shared connector executor Lambda, minimal connector contract plus JSON transform and mock order API, the deployment handler, compiler handler (async publish), execution router with admission, manual and webhook triggers, the outbox and Streams relay (shared infrastructure, reused in M6), minimal status reconciliation, draft and version APIs, and a minimal run viewer page.

## 3. Scope out

Authoring UI, Cognito user flows and RBAC (M3), real credentials, HTTP connector and OAuth (M4), approvals (M4), scheduled triggers (M4), WebSocket (M5), the full explorer (M5), native runtime (M6). In M2 the API uses a **development auth stub** (a static dev API key header mapped to a seeded org and user) that must be impossible to enable in the demo or production presets (CDK context guard plus test).

## 4. Entry criteria

- M1 exit: IR v1 frozen, expression package and differential corpus available.
- **Design resolved before coding** (spec "Resolve before"): deployment versioning (A1 #3) and managed concurrency (A1 #4). Task M2-01 and M2-02 below.
- Side-effect policy sketched (A1 #5): effect types exist in connector manifests; the retry decision matrix is written (M2-03), enforced in M4.

## 5. Work packages

### WP2.0 Design notes (first 2 to 3 days)

| Task | Output |
| --- | --- |
| M2-01 **Deployment and versioning design note**: one logical state machine per workflow; numbered immutable versions; deployment record `DEPLOY#n` stores workflow version ID, deployment ID, compiler version, artifact checksum, Step Functions version ARN, qualified Lambda version ARNs; aliases never used as execution references; lost-response reconciliation lists versions and matches the artifact hash in the version description. Reconcile the §12 vs A1 #3 naming difference (master plan section 2 item 5) | `docs/adr/0012-deployment-bindings.md` updated with the exact protocol |
| M2-02 **Managed concurrency design note** (A1 #4): admission acquired before start; tenant reservation counter for managed executions; `MaxConcurrency` only on Map; Parallel limited by compiler branch count; connector concurrency via shared admission controls and reserved Lambda concurrency where allowed; start rate throttled by the router; start rate and concurrent capacity are different measures and never summed; uncertain start response reconciled before any release | ADR-010 follow-up note |
| M2-03 **Side-effect policy note**: effect types `read`, `idempotent-write`, `non-idempotent-write`; the A1 #5 retry decision matrix; stable operation key = executionId + taskInstanceId + operation name; `Retry` only for read and idempotent-write; non-idempotent `Catch` routes ambiguous failures to the UNKNOWN_OUTCOME recorder | ADR-013 updated |
| M2-04 Error classification table (§17) codified in a shared module: invalid input / schema violation, authentication, rate limit, temporary, safe timeout, ambiguous non-idempotent | `packages/connector-sdk/src/errors.ts` |

### WP2.1 Connector contract (minimal) and mock connectors

The full SDK lands in M4; M2 builds the part the executor needs and must not paint M4 into a corner.

| Task | Detail | Acceptance |
| --- | --- | --- |
| M2-10 `ConnectorAction<I, O>` contract and `ConnectorContext` (executionId, taskInstanceId, idempotencyKey, credential provider interface, HTTP client interface, redacted logger, AbortSignal) per §11 | Types + contract tests |
| M2-11 Connector registry (in-memory manifest map) with versions; manifest includes `id, version, inputSchema, outputSchema, effect, retry defaults, rateLimited flag, providerHonoursIdempotencyKey` | Registry tests |
| M2-12 SDK wrapper: input schema validation before execute, output validation (and declared output schema, class `SCHEMA_VIOLATION`), timeout via AbortSignal, error normalization | Tests |
| M2-13 **JSON transform** connector (deterministic; uses the expression evaluator) | Golden tests |
| M2-14 **Mock order API** connector + a small mock service module (in-process for local, Lambda function URL or API Gateway route for AWS): deterministic data, induced timeouts, rate limits (429 with Retry-After), ambiguous outcomes (create order then drop the response), duplicate responses, honours an idempotency key when configured | Test kit for failure modes, used by every later chaos test |
| M2-15 Connector packaging: each connector version bundled and published as a **Lambda version** with an immutable ARN, recorded in a connector-version table item | Pipeline script in CDK custom resource or deployment step |

### WP2.2 Evaluator Lambda and executor Lambda

| Task | Detail | Acceptance |
| --- | --- | --- |
| M2-20 **Evaluator Lambda** (imports the `expressions` package, no HTTP): input `{ expressionId or inline expression, context ref, mode }`; returns boolean (choice) or mapped object (input mapping); enforces limits; output reference in S3 if over 64 KiB | Differential corpus run against it (the second of three hosts) |
| M2-21 **Connector executor Lambda**: validate input, resolve credential (stub provider in M2: none needed for the mock), run action with idempotency key, persist result to S3 (content-addressed or attempt-scoped key), return `ArtifactReference` (bucket, key, content type, byte length, checksum), classify errors into the ASL error names used by `Retry` and `Catch` | Local and AWS invocation tests |
| M2-22 Payload strategy: any value over a threshold (for example 200 KiB, below the 256 KiB state limit) is stored in S3 and passed as a reference; helper to dereference in the evaluator and executor | Test with a 1 MiB payload |
| M2-23 Execution context object passed through states: `{ executionId, organizationId, workflowVersion, startedAt, correlationId, input ref }` | Documented shape |

### WP2.3 `backend-managed`: IR to ASL

Implements `StepFunctionsCompiler implements BackendCompiler<AslArtifact>`.

| Task | Detail | Acceptance |
| --- | --- | --- |
| M2-30 State naming from IR path IDs (sanitized, length-limited, collision-free) with a diagnostic map back to node IDs | Golden maps |
| M2-31 Task and data transform lowering: Task invoking the qualified executor Lambda ARN (never an alias); `Pass` only where safe; input mapping evaluated through an evaluator Task (one extra transition per expression, **no lowering to ASL in v1**, ADR-007) | Golden ASL for linear flow |
| M2-32 Choice: evaluator Task then `Choice` on its boolean with an explicit `Default` | Golden |
| M2-33 Parallel: one branch per block; compiler enforces maximum branch count (not `MaxConcurrency`, A1 #4); all-succeed join policy semantics; first failure stops new work, siblings settle | Golden + branch limit rejection test |
| M2-34 Map: bounded `MaxConcurrency` and `maxItems` from the policy profile; results ordered by input index; stable task instance IDs include iteration index | Golden + ordering test |
| M2-35 Wait: `Wait` state with seconds or timestamp from the mapping (approvals come in M4) | Golden |
| M2-36 Retry and Catch: emit `Retry` **only** for read and idempotent-write effects with exponential backoff and jitter, bounded attempts; non-idempotent tasks: **no Retry**, `Catch` routes ambiguous failures to a "record UNKNOWN_OUTCOME" task and stops dependents (stub recorder in M2, full recovery in M4); `Catch` for classified errors to the nearest enclosing catch region | Golden + test that no `Retry` exists on a non-idempotent task |
| M2-37 Success and failure terminals: `Succeed` / `Fail` with error class mapping | Golden |
| M2-38 `validateCapabilities`: unsupported feature `E-CAP-*`, estimate history-event growth and reject plans above a safety threshold (25,000 events limit), definition size limit, state machine count quota, per-state payload risk, `W-LIMIT-*` warnings | Capability matrix tests |
| M2-39 ASL validation: run each golden ASL through an ASL schema validator in unit tests and through AWS `ValidateStateMachineDefinition` in an integration test | Both pass for all fixtures |
| M2-40 Artifact: ASL JSON + hash + diagnostic map stored together; the hash goes into the version description for reconciliation | Hash determinism test |

### WP2.4 Publishing: compiler handler and deployment handler

| Task | Detail | Acceptance |
| --- | --- | --- |
| M2-50 Draft API: `workflow.create`, `workflow.list`, `workflow.saveDraft` with `expectedRevision` (409 on stale), `workflow.get` | Concurrency test: two saves, one wins |
| M2-51 `workflow.validate` (stages 1 to 5 + capability for the target backend) returning diagnostics | Contract test |
| M2-52 `workflow.publish`: conditional create of `DEPLOY#n` and `VERSION#n` so two simultaneous publishes cannot both claim a version number; returns an operation ID; pending operation persisted with exact input revision, desired graph hash and deterministic state machine name | Race test: 2 concurrent publishes yield versions n and n+1, never duplicates |
| M2-53 **Compiler handler (async)**: load the pinned draft revision, compile, write artifacts content-addressed to S3 (`graph.json`, `compiled-ir.json`, `backend-artifact.json`) with SHA-256 checksum, record the `WorkflowVersion` (hash, compiler version, connector versions, runtime, execution policy) | Integration test |
| M2-54 **Deployment handler** (§12 protocol): generate ASL from trusted templates; allowlist qualified Lambda version ARNs; use the preapproved execution role (no user-supplied roles or ARNs); create or update the single logical state machine; `PublishStateMachineVersion` with the artifact hash in the description; store qualified version ARN; reconcile uncertain responses (describe by deterministic name, list versions, match hash and **adopt**; mismatch marks the deployment FAILED and never reuses the name); mark ACTIVE only after verification | Protocol tests below |
| M2-55 `operation.get` and `workflow.versions` | Poll until ACTIVE or FAILED |
| M2-56 Active version pointer advances only after deployment is verified; running executions stay on their pinned version (version 4 keeps running when 5 publishes) | Test |
| M2-57 Retention: never delete artifacts or deployments referenced by active executions (guard in the cleanup code even though cleanup arrives in M9) | Test |

**Deployment protocol tests (exit evidence):**

1. Lost-response: AWS creates the version, the client sees a timeout; retry adopts the deployment by name and hash; exactly one ACTIVE deployment per version and hash.
2. Hash mismatch under an existing name: deployment FAILED, name not reused.
3. AWS succeeds but the DynamoDB write fails: retry reconciles.
4. Two users publish at once: one conditional create wins.
5. Publish connector v2 mid-execution: the running execution still invokes v1 (qualified ARNs).
6. State machine quota reached: clean failure with a diagnostic.

### WP2.5 Triggers, router and admission

| Task | Detail | Acceptance |
| --- | --- | --- |
| M2-60 **Manual trigger**: `execution.start(workflowId, versionId, input, idempotencyKey)` returns 202 with execution ID; idempotency key dedupes via a conditional record | Duplicate start returns the same execution |
| M2-61 **Webhook gateway** (plain Lambda): resolve opaque public trigger ID, verify HMAC signature and timestamp window over the **raw body**, enforce payload and rate limits, resolve tenant and pinned version server side, one transaction writes the trigger-event dedupe item, the execution request and the outbox intent, return 202 after durable acceptance | Replay and forgery tests; duplicate webhook delivered 10 times gives one execution |
| M2-62 **Outbox and Streams relay** (shared with M6): DynamoDB Streams event source with bisect on error, partial batch failure reporting, 5 retries, bounded record age, on-failure SQS destination; marks outbox items sent; **sparse status index** for pending outbox; a recovery sweep placeholder (full sweep in M7, but the pending-outbox sweep is needed now for correctness: implement it in the **managed** preset as the single idempotent outbox sweep) | Crash-after-send test: duplicate publication is harmless because consumers dedupe |
| M2-63 **Execution router Lambda** (consumes `execution-requests` Standard queue): check persisted dedupe record, read the pinned runtime and version, **admission** (kill switch flag, tenant concurrent execution quota and daily run count, increment tenant counter), then start | Admission denied yields FAILED with `ADMISSION_DENIED`, nothing started |
| M2-64 Managed start: `StartExecution` with deterministic execution name and canonical input against the **qualified version ARN**; on timeout or `ExecutionAlreadyExists`, reconcile with `DescribeExecution` instead of creating a second run; uncertain start response never double-allocates nor releases early | Fault-injection test with a mocked SDK |
| M2-65 Start-rate throttle in the router (token bucket in DynamoDB or a conservative `maximumConcurrency` on the router queue) | Load smoke test |
| M2-66 Execution records: `ORG#id#EXEC#id / META` created at request time with status REQUESTED, runtime `managed`, deployment reference, idempotency key, `recoveryOf` null | Item shape in contract tests |

### WP2.6 Managed status reconciliation (minimal)

| Task | Detail | Acceptance |
| --- | --- | --- |
| M2-70 EventBridge rule for Step Functions execution status change events, to a reconciler Lambda that updates the execution projection (never overwrites a terminal state with a stale event; preserves source event ID) | Out-of-order event test |
| M2-71 Scheduled reconcile (every few minutes, only non-terminal managed executions older than a threshold) calling `DescribeExecution` | Test with a dropped event |
| M2-72 Terminal reconciliation releases the tenant counter exactly once (reservation record idempotent release, same pattern as A1 #1) | Double-release test |
| M2-73 `execution.get` snapshot and `execution.list` (GSI by org and createdAt, cursor-paged) | Contract tests |

### WP2.7 Minimal run viewer (Studio)

| Task | Detail | Acceptance |
| --- | --- | --- |
| M2-80 Dev-only pages in Studio: workflow list with "publish fixture" and "start" buttons, run list, run detail with status and raw event JSON from `GetExecutionHistory` mapped through the diagnostic map | Works against the AWS dev stack |
| M2-81 `scripts/seed` extended: create a dev org and publish the fixture workflows (`linear-3`, `choice-nested`, `parallel-wide`, `map-bounded`, `wait-long`, `retry-heavy`, `failing-connector`) | Seeded run for each succeeds or fails as designed |

### WP2.8 Infrastructure additions

| Task | Acceptance |
| --- | --- |
| M2-90 `managed-runtime` stack: Step Functions execution role (preapproved, least privilege: invoke only allowlisted connector and evaluator Lambda ARNs), logging to CloudWatch with a short retention, X-Ray enabled | IAM test: role cannot invoke arbitrary Lambdas |
| M2-91 Deployment handler role with scoped `PassRole` (only the preapproved execution role), and permission only on platform-owned state machines (resource prefix and tag condition) | cdk-nag review + policy simulator test |
| M2-92 Compute stack: compiler handler, deployment handler, router, relay, evaluator, executor, reconciler, trigger gateway; each with its own role | Per-function role listing in docs |
| M2-93 Messaging: outbox relay wiring, `execution-requests` queue consumer with partial batch failure, visibility timeout = 6 x function timeout + batch window, DLQ with `maxReceiveCount >= 5` and alarm | Config assertion tests |
| M2-94 Event bus rule for Step Functions status events | Synth test |
| M2-95 Dev auth stub guard: CDK context `devAuth=true` only in dev; CI asserts it is false for demo and production presets | Test |

## 6. Interfaces and contracts frozen

ASL generation rules and the diagnostic map, `ExecutionBackend` interface (§12: `deploy`, `start`, `cancel`, `signal`, `getStatus`, `getCapabilities`) with the managed implementation, deployment record shape, connector manifest and `ConnectorContext`, artifact reference shape, execution META shape, `EventEnvelope` v1 draft (finalised in M5), outbox item shape, tenant counter and reservation item shape.

## 7. Security gates (§25 M2)

- Restricted `PassRole`; trusted ASL templates only; allowlisted Lambda version ARNs; no user-supplied roles or ARNs.
- Least-privilege deployment role.
- Deployment protocol tests (above).
- Webhook raw-body signature, timestamp window, dedupe (replay protection).
- Dev auth stub cannot ship to demo.

## 8. Tests and evidence

| Evidence | Where |
| --- | --- |
| Golden ASL per construct and per fixture | `packages/backend-managed/test/golden` |
| ASL validation (offline and AWS API) | Unit and integration tests |
| Evaluator differential run (host 2 of 3) | `packages/expressions` runner invoked against the Lambda |
| **Lost-response publication test** (exit) | Integration test, recorded in `docs/evidence/m2.md` |
| Concurrent publish, connector v2 mid-run, hash-mismatch tests | Integration tests |
| Webhook duplicate x10, replay, forgery tests | Integration tests |
| First measurement of per-run transitions for each fixture (input to cost model) | `docs/evidence/m2-transitions.md` |
| Milestone note, effort log row | `docs/evidence/m2.md` |

## 9. ADRs

ADR-012 (deployment bindings, final protocol), ADR-013 (side-effect policy, matrix), ADR-018 (Step Functions default), ADR-010 (managed concurrency follow-up), ADR-007 (evaluator hop, measured extra transitions).

## 10. Risks and cut options

| Risk | Mitigation |
| --- | --- |
| ASL history growth or size limits hit by fixtures | Capability analysis rejects at compile time; map fixtures stay small in M2 |
| Evaluator hop adds latency and cost | Measure in M2 (transitions per fixture); the optimization for pure path references is allowed only after a differential test (spec), not now |
| IAM scoping for the deployment handler is fiddly | Test with the IAM policy simulator, document each statement |
| Outbox relay complexity early | Relay is needed anyway; keep it generic and reuse it in M6 |

Cut options: ship the webhook trigger in M3 if time is short (manual trigger is enough for the exit); keep the minimal run viewer to a JSON dump.

## 11. Deliverables checklist

- [ ] `backend-managed` StepFunctionsCompiler with golden ASL and validation
- [ ] Evaluator and executor Lambdas, JSON transform and mock order API (with failure modes)
- [ ] Draft, validate, publish, version and operation APIs
- [ ] Compiler handler and deployment handler with the full protocol and tests
- [ ] Manual and webhook triggers, router with admission, outbox relay
- [ ] Reconciliation for managed status, counter release
- [ ] Minimal run viewer, seed script with fixtures
- [ ] Managed-runtime and compute stacks with per-function roles
- [ ] Tag `m2`
