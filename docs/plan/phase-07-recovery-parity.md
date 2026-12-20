# Phase M7: Failure Recovery and Runtime Parity

**Weeks:** 3 to 4 (cumulative 30 to 39) · **Spec:** §13 (capability matrix, parity), §14 (settling, recovery invariants, capacity drift), §17 (timers), §20 (reliability, chaos), §21 (parity, expressions, idempotency criteria), §25 (M7 row and gates), A1 invariants · **Back to:** [master plan](README.md)

## 1. Goal and exit criteria

Prove the native runtime recovers from faults, and prove both runtimes agree on observable behavior. M6 built the happy path and the protocol; M7 builds the repair machinery (sweeps), the full unknown-outcome workflow, the chaos harness with sixteen recorded experiments, and the parity suite.

**Exit (spec):** chaos experiments recorded; parity suite passes on a defined workflow set.

## 2. Scope in

Recovery handler with all sweeps, version-guarded capacity correction, full UNKNOWN_OUTCOME and RECONCILIATION_REQUIRED operator flow, cooperative cancellation edge cases, fault-injection framework (`pnpm chaos`), all chaos experiments from §20, parity suite and normalized comparison, three-host expression differential run, first runbooks, and the EX-11 operations metrics for the native runtime.

## 3. Scope out

Final security audit and benchmarks (M8), runtime comparison UI and report (M8), BYOC delivery (M9).

## 4. Entry criteria

M6 exit: reducer, workers, capacity reservations, timers and replay all pass. The M6 fixtures run on both backends.

## 5. Work packages

### WP7.1 Recovery handler and sweeps

One Lambda (`recovery handler`), scheduled with EventBridge Scheduler, each sweep idempotent and bounded per run. Sweeps are **enabled only in the experimental preset** (managed preset keeps just the outbox and reconcile jobs from M2/M4). Every sweep respects the kill switch and can be turned off when idle to limit idle cost (§22).

| Task | Detail | Acceptance |
| --- | --- | --- |
| M7-01 **Outbox sweep** (every minute): finds pending outbox items older than a threshold via the sparse status+expiry index and republishes; never relies on stream retention (24 h); verify each item on the primary record before acting | Test: item whose stream record was skipped is republished |
| M7-02 **Lease sweep**: expired leases via the sparse GSI, verify against the primary attempt item, mark the attempt EXPIRED, send the command that lets the reducer decide RETRY_WAIT (safe effects) or UNKNOWN_OUTCOME (non-idempotent) | Test |
| M7-03 **Timer sweep** (every minute): overdue timers via the sparse overdue-timer index; reissue `TimerElapsed` with the same generation; generation check keeps late or duplicate fires harmless | Test: missed schedule found and fired once |
| M7-04 **Dispatch sweep** (every minute): READY tasks via the sparse GSI bucketed by tenant; send a bounded `DispatchReady` command to each owning execution group; report **READY backlog age** as a metric (up to about one minute under saturation) | Test with a full tenant cap |
| M7-05 **Capacity sweep** (every 5 minutes, A1 #1 version): lists candidate non-terminal reservations through the index, **verifies each with strongly consistent reads of reservation and attempt**, releases stale ones individually through the idempotent release transaction; **never recomputes the counter from index results**; every correction raises an alarm and emits `capacity.drift_corrected`; drift uncorrected for several passes raises a louder alarm | Race test: a sweep concurrent with an allocation never breaches the limit; guarded correction fails and retries next pass |
| M7-06 **Parked command sweep**: re-evaluates commands parked as "early" | Test |
| M7-07 **Schedule cleanup**: delete leftover one-time schedules of terminal executions | Test |
| M7-08 **Reconciliation deadline sweep**: reconciliation timeouts and approval expiry backstop | Test |
| M7-09 Sweep observability: duration, items processed, corrections, errors; alarms on repeated failures | Dashboard |
| M7-10 Idle-cost switch: CDK parameter to disable sweep schedules in the demo stack when idle (documented; default on in experimental preset) | Synth test |

### WP7.2 Unknown outcome and reconciliation (full)

| Task | Detail | Acceptance |
| --- | --- | --- |
| M7-20 State flows end to end per §14: UNKNOWN_OUTCOME task, independent branches keep running first, then execution RECONCILIATION_REQUIRED (waiting tasks do not mask it: "RECONCILIATION_REQUIRED wins") | Reducer + integration tests |
| M7-21 Operator workflow: review panel with attempt history, operation key, connector idempotency capability, evidence form (required note), actions (succeeded with optional recorded output / failed / retry), role gate (Operator and up), audit record | e2e |
| M7-22 Deadline passes or operator abandons: execution FAILED with `UNRECONCILED`/`RECONCILIATION_TIMEOUT`; task remains UNKNOWN_OUTCOME and visible | Test |
| M7-23 Cancel while UNKNOWN_OUTCOME: execution moves to RECONCILIATION_REQUIRED with continuation CANCELLING, then ends CANCELLED after the operator resolves it (never RUNNING) | Property + integration test |
| M7-24 Cancellation summary lists completed and **uncertain** external effects; cancelled run is not a rollback | UI + test |
| M7-25 Managed vs native recovery model documented in the capability matrix (managed: terminate and reconcile with `recoveryOf`; native: suspend and resume) and surfaced in the UI | Docs + UI badge |

### WP7.3 Chaos framework and experiments

| Task | Detail | Acceptance |
| --- | --- | --- |
| M7-30 **Fault injection hooks** in `testkit`: wrap adapters (repository, queue publisher, scheduler, connector HTTP) so tests and AWS runs can inject: crash before/after an operation, drop a response, duplicate a message, delay a message, throttle, kill a worker mid-attempt (throw at a named point), skip a managed event | Hooks are inert unless explicitly enabled by test configuration; **cannot be enabled by a customer request or environment variable in the demo preset** (guard + test) |
| M7-31 `pnpm chaos <name>` runner: sets up fixtures, injects, waits for quiescence, collects logs, evaluates expectations, **runs the replay test** (recorded events replay equals stored state), and writes a report | Runs locally against in-memory and on the sandbox stack |
| M7-32 Report format records for every experiment: initial state, injected fault, expected outcome, actual outcome, recovery latency, relevant logs, pass/fail, before and after states (§20) | `docs/evidence/chaos/<name>.md` generated |
| M7-33 Implement experiments (§20 table, original ten): duplicate webhook x10 gives one execution; worker crash before the API call (safe retry); crash after an idempotent operation (no duplicate logical effect); crash after an ambiguous write (reconciliation required); two parallel tasks finish together (join once); outbox publisher crashes after sending (duplicate ignored); user offline during execution (UI catches up); external rate limit (delayed retry, bounded concurrency); managed notification omitted (reconcile repairs projection); invalid cross-tenant request (denied) | All pass |
| M7-34 Implement the six additional experiments (§20 v1.2): capacity sweep races with an allocation; old worker returns after a newer attempt (stored as `LATE_RESULT`); timer fires after cancellation; AWS publication response lost (retry adopts the deployment by name and hash); two users publish at the same time; cancel arrives while an attempt is UNKNOWN_OUTCOME | All pass |
| M7-35 Playwright-driven chaos for UI items (user offline, reconnect) | Pass |
| M7-36 Add every A1 acceptance test not yet automated: delay-the-index, double release, uncertain start neither double-allocates nor releases early, publish connector v2 mid-execution | Pass |
| M7-37 Record **recovery latency** per experiment (inputs to the §21 benchmark "recovery" column) | In reports |

### WP7.4 Parity suite (§13, ADR-016)

Parity means equivalent **normalized** outputs, branch decisions, expression results, map ordering and compatible error classes. It does not mean identical internals, cancellation or timing.

| Task | Detail | Acceptance |
| --- | --- | --- |
| M7-40 **Normalizer**: converts a finished execution from either runtime into `{ terminalStatus, finalOutput, branchDecisions[], taskOutputs by path ID, mapAggregates (ordered), errorClasses[], skippedTasks[] }`, stripping timing, IDs, attempt internals | Unit tests |
| M7-41 **Defined workflow set** (ties to §21 eight workloads): short sequential, wide parallel, nested conditional, bounded map, long-duration wait (short in CI, long manual), retry-heavy, failure-recovery, multi-tenant contention (parity is on outputs, contention measured in M8) | Each fixture has a pinned input and expected normalized output |
| M7-42 Parity runner: publishes each fixture to both backends (same version, two deployment records, **no migration**, ADR-012), runs with identical inputs and mock connector seeds, compares normalized results | Report with diffs |
| M7-43 Documented acceptable differences (cancellation, recovery model, timing, history limits, per-attempt detail) in `docs/parity.md`; the runner whitelists exactly these | Doc + code match |
| M7-44 **Expression differential run across three hosts**: the M1 corpus run in the Studio worker (browser), the native worker (in process) and the managed evaluator Lambda; results identical | CI job (browser host via Playwright; Lambda host via sandbox) |
| M7-45 Error class parity: same failing connector produces the same normalized class on both (`SCHEMA_VIOLATION`, `EXPRESSION_ERROR`, rate limit retries, `UNKNOWN_OUTCOME`...) | Test |
| M7-46 Retry semantics parity for non-idempotent connectors: no automatic retry on either runtime | Test |
| M7-47 Parity gate in CI for the fast subset; full set before tagging | CI |

### WP7.5 Operations and runbooks (EX-11)

| Task | Acceptance |
| --- | --- |
| M7-50 Native metrics on the dashboard: queue age, worker utilization, throttles, transaction conflicts, overdue timers, pending outbox, DLQ depth, READY backlog age, capacity drift corrections | Dashboard JSON |
| M7-51 First drafts of the runbooks (§20 list): stuck executions, aged outbox, increasing DLQ depth, throttling, tenant capacity drift, secret rotation, unwanted spend (kill switch), unknown-outcome reconciliation, rollback | `docs/runbooks/*.md`; each states symptom, diagnosis query, safe action, **never redrive a non-idempotent operation without verifying its prior outcome** |
| M7-52 Documented manual redrive procedure for DLQs | Runbook |
| M7-53 Kill switch honoured by sweeps and workers | Test |

## 6. Interfaces and contracts frozen

Chaos report format, parity normalized form and the allowed-differences list, sweep schedule and parameters, fault injection hook API.

## 7. Security gates (§25 M7)

- Chaos experiments recorded with the §20 fields.
- Fault-injection hooks cannot be enabled in the demo or production presets.
- Operator reconciliation requires role + evidence + audit.
- Sweeps run with the recovery handler's narrowly scoped IAM role (query and repair designated stale operations only).

## 8. Tests and evidence

| Evidence | Where |
| --- | --- |
| Sixteen chaos reports with before/after states and replay checks | `docs/evidence/chaos/` |
| Parity report across the defined workflow set | `docs/evidence/m7-parity.md` |
| Three-host expression differential result | CI artifact |
| Recovery latency table | `docs/evidence/m7-recovery.md` |
| First runbooks | `docs/runbooks/` |
| Milestone note, effort log row | `docs/evidence/m7.md` |

## 9. ADRs

ADR-016 (parity semantics, final), ADR-013 and ADR-014 follow-ups, ADR-010 follow-up (sweep behaviour as built), a new ADR for the fault-injection design.

## 10. Risks and cut options

| Risk | Mitigation |
| --- | --- |
| Chaos on real AWS is slow and costs money | Run each experiment on in-memory adapters first, then once on the sandbox with a spend check |
| Hidden bugs surface late (join race, stale timer) | Capture each as a regression test and in the "hardest bugs" write-up for the portfolio (§26) |
| Parity differences larger than expected | Fix real bugs, whitelist only differences the spec names; never loosen the normalizer to hide a defect |

Cut options (experimental scope first): schedule cleanup sweep polish, parked-command sweep, extra metrics. **Do not cut** the capacity sweep, lease/timer sweeps, unknown-outcome flow, the sixteen experiments, or the parity suite.

## 11. Deliverables checklist

- [ ] Recovery handler with outbox, lease, timer, dispatch, capacity, parked and cleanup sweeps
- [ ] Full unknown-outcome and reconciliation flow with operator UI
- [ ] Fault injection framework and `pnpm chaos`
- [ ] 16 chaos experiments recorded
- [ ] Parity suite, normalizer, documented differences
- [ ] Three-host expression differential passing
- [ ] Runbooks (first versions) and native dashboards
- [ ] Tag `m7`
