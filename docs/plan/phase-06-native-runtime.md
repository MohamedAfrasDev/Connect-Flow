# Phase M6: Experimental Native Runtime

**Weeks:** 7 to 9 (cumulative 27 to 35) · **Spec:** §13 (native runtime), §14 (state machines, scheduling, capacity), §15 (DynamoDB), §16 (outbox, queues, replay), §17 (timers, approvals), A1 #1, #2, #8, §25 (M6 row and gates) · **Back to:** [master plan](README.md)

## 1. Goal and exit criteria

Build a bounded, **opt-in** serverless orchestration engine that executes the same IR as Step Functions: a pure deterministic reducer, transactional persistence, an outbox, FIFO per-execution commands, leased and fenced workers, durable timers, and a per-tenant capacity counter with reservations. It is an engineering experiment (ADR-019). It must not be required by anything else, and the platform must work normally with it absent.

**Exit (spec):** the required experimental capabilities pass; the replay test passes.

Required capabilities (§13): sequential tasks, conditional branching, bounded parallel execution, retry policies, transactional outbox, idempotency, worker leasing and fencing, durable timers, recovery from worker failure (basic here; sweeps in M7), unknown external outcomes. **Not required:** advanced fairness, arbitrary graph execution.

## 2. Scope in

Production reducer and transition tables, `NativeCompiler`, DynamoDB and in-memory persistence adapters, outbox relay wiring for native commands, FIFO command queue and Standard task queues, orchestrator Lambda, workers with leases and fences, capacity reservations, retries, durable timers (EventBridge Scheduler), native approvals, cancellation, replay, local inline runner, Studio runtime selection and explorer parity for native runs, the `experimental` CDK preset.

## 3. Scope out

Recovery sweeps and chaos experiments (M7), parity suite (M7), benchmarks (M8), heartbeats and tasks over 15 minutes (unsupported in v1), weighted fairness and Saga compensation (M10), custom breakpoints (M10).

## 4. Entry criteria

- M5 exit (platform usable). Event envelope, projector and explorer exist and are reused.
- **Resolve before starting (spec "Resolve before"):** capacity reservations (A1 #1) and the consolidated state tables (A1 #2). Task M6-01 and M6-02.
- Preset isolation re-verified (A1 #8): managed preset still synthesizes zero native resources.
- Effort log: start recording native-runtime hours separately. They feed the §21 "implementation effort" metric.

## 5. Work packages

### WP6.0 Design freeze (first 3 to 4 days)

| Task                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Output                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| M6-01 **Capacity reservation design** (A1 #1): per-attempt reservation `TENANT#id / RESERVATION#attemptId`; dispatch is one transaction that checks `inFlight < limit`, increments, creates the reservation (condition: not exists) and writes the outbox item; release is idempotent by reservation ID (conditional status to RELEASED + decrement in one transaction); an index only finds candidate stale reservations, each verified with a strongly consistent read then released individually; the counter is **never recomputed from index results**; counter carries a version | Design note + ADR-010 final                |
| M6-02 **State table consolidation** (A1 #2): execution states REQUESTED, QUEUED, RUNNING, WAITING, FAILING, CANCELLING, RECONCILIATION_REQUIRED, SUCCEEDED, FAILED, CANCELLED; `CANCEL_REQUESTED` and RUNNING to FAILED removed; RECONCILIATION_REQUIRED stores a continuation (RUNNING, CANCELLING, FAILING) and returns **only** to it; the table is the single source for reducer and tests                                                                                                                                                                                         | Typed constant reviewed against §14 and A1 |
| M6-03 Command catalogue: user commands (start, cancel, approve), internal (dispatch, `DispatchReady`, timer elapsed, result, continuation), with `commandId` and a **precondition** each; classification Duplicate / Stale / Early / Applicable                                                                                                                                                                                                                                                                                                                                        | `packages/reducer/src/commands.ts`         |
| M6-04 Item shape catalogue for `Executions` and `Delivery` tables incl. new GSIs (overdue timers, expired leases, READY by tenant, non-terminal reservations, pending outbox)                                                                                                                                                                                                                                                                                                                                                                                                          | Key-design doc + tests                     |

### WP6.1 Reducer (`reducer`, pure)

| Task                                                                                                                                                                                                                                                                                                                                             | Detail                                                                       | Acceptance |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ---------- |
| M6-10 Promote the M1 spike into the production reducer: `reduce(state, command) -> TransitionResult { nextState, events, outbox, updates }`. **Deterministic contract** (§13): no clock, no randomness, no AWS, no network, no database; time, IDs, jitter seeds supplied in the command or by the adapter beforehand                            | Lint ban + test that fails if `Date`, `Math.random`, `crypto` are referenced |
| M6-11 Execution, task and attempt transition tables as typed constants, rendered into docs; **any unlisted transition is rejected and recorded as an `invalid_transition` event**                                                                                                                                                                | Table-driven tests generated from the constants cover every row              |
| M6-12 Dependency resolution: counters decrement when a predecessor succeeds or is skipped; READY at zero; unselected branch contributes skip decisions; join counts only selected predecessors                                                                                                                                                   | Unit + property tests                                                        |
| M6-13 Choice evaluation once, branch decision recorded; map expansion with stable IDs including the iteration index; ordered aggregate by input index; **wide fan-outs expanded through bounded, resumable continuation commands** (DynamoDB transaction limit 100 items / 4 MB)                                                                 | Test with a 1,000-item map                                                   |
| M6-14 Parallel join (`all-succeed`): first failure stops new work in siblings, running siblings settle, then error propagates; successor scheduled at most once                                                                                                                                                                                  | Race tests (two branches finish together)                                    |
| M6-15 Retry scheduling: attempts left, backoff from recorded time + jitter seed, retry timer with generation; retry only for read and idempotent-write effects; non-idempotent timeouts go to UNKNOWN_OUTCOME                                                                                                                                    | Matrix test from A1 #5                                                       |
| M6-16 Cancel and settle: QUEUED to CANCELLED directly; RUNNING/WAITING to CANCELLING (persist intent, stop dispatch, cancel WAITING tasks, bump timer generations); `CREATED` attempts moved to VOIDED; FAILING settles then FAILED; CANCELLING/FAILING with an UNKNOWN_OUTCOME go to RECONCILIATION_REQUIRED and resume the stored continuation | Test: operator resolving during CANCELLING ends in CANCELLED, never RUNNING  |
| M6-17 Command classification (duplicate, stale, early, applicable): early commands deferred with a bounded count then **parked**                                                                                                                                                                                                                 | Tests per class                                                              |
| M6-18 Timer and approval generation checks; approval rejection is a normal output; approval expiry gives `APPROVAL_EXPIRED`                                                                                                                                                                                                                      | Tests                                                                        |
| M6-19 **Apply function** (`apply(state, event)`) rebuilding state from state-transition events, used by replay and by the reducer itself                                                                                                                                                                                                         | Replay property test (below)                                                 |
| M6-20 Property tests over random event orders: terminal states never leave, join successor once, stale fence never applies, `inFlight` accounting consistent, no transition outside the tables                                                                                                                                                   | fast-check suite                                                             |

### WP6.2 `NativeCompiler`

| Task                                                                                                                                                                                      | Detail                  | Acceptance |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ---------- |
| M6-30 Implement `NativeCompiler implements BackendCompiler<NativePlan>`: IR to a dependency-counter plan with tasks, deps, join counters, skip decisions (matches the §10 worked example) | Golden native plans     |
| M6-31 Capability checks (`E-CAP-*`): tasks over 15 minutes unsupported, features not in the matrix, size bounds for plans (item-size limit of plan chunks)                                | Capability matrix tests |
| M6-32 Native deployment record: immutable plan in S3 with the same artifact hash; `DEPLOY#n` per backend; no mutable aliases; ACTIVE only after verification                              | Deployment test         |
| M6-33 Publish flow supports choosing `native` and publishing the same version to both backends for comparison (no migration)                                                              | e2e                     |

### WP6.3 Persistence adapters

| Task                                                                                                                                                                                                                                                                                                                                    | Detail                                                  | Acceptance |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------- |
| M6-40 `ExecutionRepository.commitTransition` on DynamoDB: **one `TransactWriteItems`** updating the command dedupe record, task states, execution revision (condition on expected revision), execution events, tenant counter and reservation, and outbox items; within 100 items and 4 MB; strongly consistent reads for reducer state | Transaction tests incl. conflict, retry, size splitting |
| M6-41 Event IDs `revision:ordinal` and zero-padded event sort keys; the revision is safe to derive because the orchestrator is the **only writer** of execution metadata                                                                                                                                                                | Test                                                    |
| M6-42 In-memory implementation with identical semantics (conditional writes, revision checks) for unit tests and local mode; shared **contract test suite** runs against both                                                                                                                                                           | Both pass                                               |
| M6-43 GSIs and sparse indexes: pending outbox, overdue timers, expired leases, READY tasks by tenant, non-terminal reservations, executions by org/createdAt (existing)                                                                                                                                                                 | Access-pattern tests                                    |
| M6-44 Plan loading with caching keyed by deployment ID (immutable, so cache safely)                                                                                                                                                                                                                                                     | Test                                                    |

### WP6.4 Messaging and the orchestrator

| Task                                                                                                                                                                                                                  | Detail                         | Acceptance |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ---------- |
| M6-50 `native-commands` **FIFO** queue, `MessageGroupId` = execution ID; deduplication ID optimization only (**persisted dedupe is the authority**)                                                                   | Queue config tests             |
| M6-51 Standard task queues: `http`, `integration`, `data`, each with a DLQ (`maxReceiveCount >= 5`), event-source `maximumConcurrency` (minimum 2), **not reserved concurrency** as the throttle                      | Config assertions              |
| M6-52 Visibility timeout = 6 x function timeout + batching window; partial batch failure reporting on every consumer; FIFO consumer stops processing a group after its first failure and reports the rest unprocessed | Consumer unit tests            |
| M6-53 **Orchestrator Lambda**: receive command batch, per message: load state (strongly consistent), classify, reduce, commit transition, ack; exits; never sleeps                                                    | Integration test of a sequence |
| M6-54 **Relay** (reuse M2): publishes outbox items to the FIFO group (execution commands) or to the right Standard task queue; marks sent; duplicates harmless                                                        | Crash-after-send test          |
| M6-55 Router update: native start command; router reserves admission then sends `start`                                                                                                                               | Test                           |
| M6-56 Reserved concurrency used only as a backstop for the orchestrator and relay where the account quota allows (preflight flag)                                                                                     | Works with flag off            |
| M6-57 Concurrency boundaries documented and checked by preflight: sum of worker queue limits + orchestrator + relay + evaluator + managed start rate below account quota minus headroom (§14)                         | Preflight check                |

### WP6.5 Workers, leases and fencing

| Task                                                                                                                                                                                                                                                                                                               | Detail                                         | Acceptance |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- | ---------- |
| M6-60 Worker handler per queue: validate `TaskDispatch { organizationId, executionId, taskInstanceId, attemptId, connector, inputRef, idempotencyKey, deadline }`; **claim attempt** with a conditional write that increments the fence and returns `AttemptLease { attemptId, ownerId, fencingToken, expiresAt }` | Concurrent double-claim test: exactly one wins |
| M6-61 Execute with the connector SDK: resolve connector version (pinned), check credential status, evaluate inputs in process with the **shared evaluator** (host 3 of 3), run with the stable idempotency key, validate output vs `outputSchema` and the declared schema (`SCHEMA_VIOLATION`)                     | Differential corpus runs in this host          |
| M6-62 **Result commit**: in one transaction scoped to the worker's own attempt item, write the immutable result artifact reference **and** the result outbox item (worker never modifies execution metadata)                                                                                                       | Test: worker cannot write META (IAM + code)    |
| M6-63 Lease renewal to the deadline on RUNNING; no heartbeats in v1                                                                                                                                                                                                                                                | Test                                           |
| M6-64 **Stale worker**: a result with a stale fence or old attempt is stored as a `LATE_RESULT` event (diagnostic class) and never applied                                                                                                                                                                         | Fault-injection test                           |
| M6-65 Cooperative cancel: worker watches cancel intent via the abort signal; late success after cancel recorded as SUCCEEDED per §14                                                                                                                                                                               | Test                                           |
| M6-66 Per-attempt credential status check (§25 M6 gate)                                                                                                                                                                                                                                                            | Test with a revoked credential                 |

### WP6.6 Capacity and scheduling

| Task                                                                                                                                                              | Detail                                                                   | Acceptance |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------- |
| M6-70 Tenant capacity counter `TENANT#id / CAPACITY` with `inFlight`, `limit`, `version`; reservation items per attempt; dispatch transaction per M6-01           | **Race test:** more concurrent dispatches than the limit never exceed it |
| M6-71 Idempotent release in the terminal-attempt transaction, guarded by the previous status: **double release changes the counter once**                         | Test                                                                     |
| M6-72 Capacity full: task stays READY with no per-task timer; reducer dispatches waiting READY tasks of the same execution whenever one of its attempts completes | Test                                                                     |
| M6-73 Ready-task selection: within a tenant dispatch in `readyAt` order up to the tenant cap and the execution parallel limit (policy)                            | Test                                                                     |
| M6-74 Per-tenant, per-connector counter item for connectors flagged rate-limited                                                                                  | Test                                                                     |
| M6-75 Delay-the-index test: a reservation missing from the index is not lost (reservation verified by primary read)                                               | Test                                                                     |
| M6-76 Basic drift detector (read-only reporting) now; the guarded correction sweep ships in M7                                                                    | Metric emitted                                                           |

### WP6.7 Timers, waits, approvals (native)

| Task                                                                                                                                                                                                                                                                                                                                                                           | Detail                                                | Acceptance |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- | ---------- |
| M6-80 Wait/delay and retry timers: the transition writes WAITING/RETRY_WAIT, the timer record and generation in one transaction; the relay creates a **deterministic one-time EventBridge Scheduler** schedule (name from execution ID + task ID + generation, delete-after-completion); on fire sends `TimerElapsed` to the execution's FIFO group; reducer checks generation | Duplicate create idempotent; stale generation ignored |
| M6-81 Late timer after cancel does nothing (generation bumped)                                                                                                                                                                                                                                                                                                                 | Test                                                  |
| M6-82 Native approvals: approval record, execution WAITING, decision transaction verifies role, status, deadline, writes decision + resume command; reuses the M4 approval UI and decision link                                                                                                                                                                                | e2e                                                   |
| M6-83 Never use delayed FIFO messages for timers (lint note + review checklist)                                                                                                                                                                                                                                                                                                | Doc                                                   |

### WP6.8 Unknown outcome (basic) and operator reconcile

| Task                                                                                                                                                                                                                          | Acceptance    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| M6-90 Lease expiry or timeout on a non-idempotent write moves the task to UNKNOWN_OUTCOME, execution to RECONCILIATION_REQUIRED when nothing else is runnable (independent branches continue first)                           | Reducer tests |
| M6-91 Operator reconcile (`execution.reconcileTask`, extended from M4) works for native runs: `succeeded`, `failed`, or `retry` with an evidence note, role check and audit; execution returns to its **stored continuation** | Test          |
| M6-92 Reconciliation deadline timer: `RECONCILIATION_TIMEOUT` (the task stays UNKNOWN_OUTCOME and visible)                                                                                                                    | Test          |

### WP6.9 Replay, local runner, Studio integration

| Task                                                                                                                                                                                                                                                                                                                | Detail                                                                                                                             | Acceptance |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| M6-100 **Replay**: start from an explicit initial state or snapshot at a stated revision, apply state-transition events in sequence order through `apply`, produce deterministic state; **never calls a connector or sends a message**; old schema versions upcast first                                            | **Replay test (exit):** for recorded executions, replay equals stored state; with all external clients stubbed it makes zero calls |
| M6-101 Snapshots: periodic state snapshot items to bound replay cost (optional)                                                                                                                                                                                                                                     | Test                                                                                                                               |
| M6-102 **Local inline runner**: runs a compiled plan using in-memory repository, queues and timers (fake clock) for instant authoring feedback; not a substitute for integration tests                                                                                                                              | `pnpm dev` can run a workflow locally                                                                                              |
| M6-103 Mock connectors available locally: HTTP echo, delayed, flaky, non-idempotent order API (from M2)                                                                                                                                                                                                             | Used by chaos in M7                                                                                                                |
| M6-104 Studio: enable the native runtime choice in the publish dialog (with an "experimental" badge), show runtime on runs; the explorer reads the **same projection** for native runs (projector consumes native events); attempt, lease and fence details shown in the task inspector (§13 "per-attempt control") | e2e on a native run                                                                                                                |
| M6-105 Execution `getCapabilities()` surfaced to the compiler diagnostics shown in the editor (E-CAP for the chosen backend)                                                                                                                                                                                        | Test                                                                                                                               |

### WP6.10 Infrastructure: the `experimental` preset (A1 #8)

| Task                                                                                                                                                                                                                                                                                                                                                                   | Acceptance        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| M6-110 `native-runtime` stack (only in `experimental` preset): FIFO queue, task queues, DLQs, orchestrator, workers, relay wiring, recovery/capacity placeholders, scheduler role and group, per-function IAM roles (orchestrator updates execution state and creates outbox; worker reads artifacts and permitted credentials only and writes only its attempt items) | Synth tests       |
| M6-111 **Preset isolation re-verified:** managed preset deploys and runs a workflow with **zero native resources**; a cost report lists no native resources under the managed preset                                                                                                                                                                                   | Tests in CI       |
| M6-112 IAM least-privilege review of each native function with the policy simulator                                                                                                                                                                                                                                                                                    | Notes in evidence |

## 6. Interfaces and contracts frozen

Transition tables, command catalogue and classes, reducer signature, `TaskDispatch`, `AttemptLease`, reservation items, native plan format, `LATE_RESULT` event, timer naming scheme, the `ExecutionBackend` native implementation.

## 7. Security gates (§25 M6)

- Fencing and stale-result tests.
- Capacity race test.
- Credential status check per attempt.
- Workers have no write access to execution metadata (IAM and code).
- Native stack IAM review; no user-supplied ARNs.

## 8. Tests and evidence

| Evidence                                                          | Where                                                               |
| ----------------------------------------------------------------- | ------------------------------------------------------------------- |
| Every row of the §14 tables covered; invalid transitions rejected | `packages/reducer/test/tables`                                      |
| **Replay test** (exit)                                            | `packages/reducer/test/replay`, integration replay on recorded runs |
| Capacity race, double release, delayed index                      | `packages/backend-native/test/capacity`                             |
| Join-once race, stale fence, duplicate command                    | Integration                                                         |
| Required capability checklist with a passing test each            | `docs/evidence/m6-capabilities.md`                                  |
| Same fixtures running on native locally and on AWS                | Seeded runs                                                         |
| Hours spent on the native runtime so far                          | Effort log                                                          |

## 9. ADRs

ADR-002 (dual runtime), ADR-003 (single owner), ADR-008 (outbox, transactions), ADR-009 (FIFO group per execution), ADR-010 (final), ADR-014 (timers), ADR-019 (bounded experiment), plus a new ADR for the reducer determinism contract.

## 10. Risks and cut options

| Risk                                      | Mitigation                                                                                                                                                                   |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Biggest and riskiest phase (7 to 9 weeks) | Order of work: reducer + tables + tests (pure, local) first; adapters second; AWS integration last. A pure reducer with an in-memory runner is already a demonstrable result |
| Transaction limits on wide fan-out        | Continuation commands from the start (M6-13)                                                                                                                                 |
| Hot partitions on a highly parallel run   | Bounded fan-out, measure conflicts in M8, shard only with evidence                                                                                                           |
| Schedule overrun                          | Spec rule: cut experimental scope **beyond** the required list first; the managed path is already shippable                                                                  |

Cut options, in order: native approvals (keep managed), local inline runner polish, snapshots, per-connector counters, native explorer extras. **Do not cut:** reducer tables, fencing, outbox, replay test, capacity reservations (they are the experiment).

## 11. Deliverables checklist

- [ ] Reducer with typed tables and exhaustive tests
- [ ] NativeCompiler with golden plans and capability checks
- [ ] DynamoDB and in-memory repositories with shared contract suite
- [ ] FIFO command queue, task queues, orchestrator, relay wiring
- [ ] Workers with leases, fences, `LATE_RESULT`
- [ ] Capacity reservations and counters with race test
- [ ] Durable timers, native approvals, cancellation, basic unknown-outcome
- [ ] Replay test, local inline runner
- [ ] Studio runtime selection and native run explorer
- [ ] `experimental` CDK preset, preset isolation re-verified
- [ ] Tag `m6`
