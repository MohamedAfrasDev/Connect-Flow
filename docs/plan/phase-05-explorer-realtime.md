# Phase M5: Execution Explorer and Realtime

**Weeks:** 3 to 4 (cumulative 20 to 26) · **Spec:** §04 (EX-09 to EX-11, ST-10), §07 (execution state, targets), §16 (events, envelopes, replay contract, artifacts), §18 (realtime and observability), §19 (WebSocket authorization), A1 #7, §25 (M5 row and gates) · **Back to:** [master plan](README.md)

## 1. Goal and exit criteria

Make runs observable: a unified execution read model, a full explorer (list, filter, graph overlay, timeline, task inspector, artifact inspector), live updates over WebSocket with durable catch-up, operations dashboards, and cancel/rerun. This closes the **managed platform**: after M5 a usable product exists even if the native runtime never ships.

**Exit (spec):** the reconnect catch-up test passes; a usable platform demo is recorded.

## 2. Scope in

Event identity and envelope (final), projector and read models, explorer APIs and UI, debug overlay on the editor canvas, artifact access (signed URLs, redaction), WebSocket API with subscription authorization and revocation, snapshot + cursor catch-up, cancel and rerun for managed runs, logs, traces and metrics, operations views (queue age, failures, DLQ inspection), cost metrics, approval inbox live updates.

## 3. Scope out

Native-runtime-specific views (leases, fences, attempt events appear in M6/M7 but use the same model), runtime comparison UI (M8), advanced debugging (M10), collaboration presence (M10).

## 4. Entry criteria

- M4 exit.
- **Event identity decided before projector work starts** (A1 #7): events are identified by `executionRevision:eventOrdinal` (for example `12:001`, `12:002`), unique and totally ordered per execution; the WebSocket cursor and replay use this pair.
- Event classes agreed: **state-transition** (rebuild state), **audit** (operator and management actions), **diagnostic** (stale results, rejected commands), **telemetry** (not part of replay).

## 5. Work packages

### WP5.1 Event model (`events` package)

| Task                                                                                                                                                                                                                                                                        | Detail                                                                             | Acceptance |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------- |
| M5-01 Final `EventEnvelope { eventId, eventType, schemaVersion, organizationId, executionId?, correlationId, causationId?, occurredAt, payloadRef }`, `eventId` for execution events = `revision:ordinal`                                                                   | Contract tests; a transition emitting four events yields four distinct ordered IDs |
| M5-02 Event class registry and the domain event catalogue from §16 (`workflow.version.published`, `execution.requested/started/completed/failed/cancelled`, `task.*`, `approval.*`, `timer.elapsed`, `capacity.drift_corrected`)                                            | Typed union + docs                                                                 |
| M5-03 **Upcasters**: consumers accept all earlier `schemaVersion`s; test fixtures for v1 to vN                                                                                                                                                                              | Upcast tests                                                                       |
| M5-04 Message classes kept separate (§16): user commands, internal orchestration commands, domain events, worker result events; telemetry never goes through the envelope                                                                                                   | Docs + lint-level naming rule                                                      |
| M5-05 Cursor type and comparison (`revision`, `ordinal`), cursor encoding for APIs and WebSocket                                                                                                                                                                            | Property test of total order                                                       |
| M5-06 Managed-run event adapter: map Step Functions history events and EventBridge status events into the normalized event model (state-transition class), preserving **source event IDs**; synthesize ordinals deterministically so a re-projection produces identical IDs | Idempotent re-projection test                                                      |

### WP5.2 Projector and read models

| Task                                                                                                                                                                                                                                            | Detail                                                | Acceptance |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ---------- |
| M5-10 **Execution projector** Lambda: builds `EVENT#zero-padded-seq` items, `TASK#id`, `ATTEMPT#...` projections and updates `META` for managed runs; consumes from the reconcile path and the EventBridge rule; idempotent per source event ID | Replaying the same input twice yields identical items |
| M5-11 Mapping from state names to IR path IDs and `sourceNodeId` using the **diagnostic map** stored at publish (M2), so history maps back to the canvas                                                                                        | Test on every fixture                                 |
| M5-12 GSIs finalized: executions by org and createdAt; by workflow and createdAt; filter by status via query filter + status-bucket sparse index only if needed; document the access patterns table with a test per pattern (§15)               | No Scan in any API path (lint/test)                   |
| M5-13 Principle 8 (read models are projections): any **actionable** result (cancel, reconcile, decide approval) re-validates against the primary record                                                                                         | Tests that acting on a stale projection fails safely  |
| M5-14 Retention: execution items TTL and artifacts retention per policy profile; TTL treated as cleanup, not scheduling                                                                                                                         | Config tests                                          |

### WP5.3 Execution APIs

| Task                                                                                                                                                                                                           | Detail                                                                                                 | Acceptance |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------- |
| M5-20 `execution.list` with filters (status, workflow, version, runtime, date range, correlation ID) and cursor pagination                                                                                     | Pagination tests                                                                                       |
| M5-21 `execution.get` snapshot (status, versions, deployment, timing, error class, counts, `recoveryOf`)                                                                                                       | Contract test                                                                                          |
| M5-22 `execution.tasks` (cursor-paged attempts per task, with retry history) and `execution.events` (cursor-paged, after a given cursor)                                                                       | Tests                                                                                                  |
| M5-23 `execution.artifacts`: authorized artifact access returning **short-lived signed URLs** or a **redacted representation**; checks tenant and role; never returns secrets; size guard for large payloads   | Tests with a planted secret in an output (redacted by key and by registered credential value patterns) |
| M5-24 `execution.cancel`: persist cancel intent **before** invoking the backend cancel (`StopExecution`); UI shows that completed external effects are not rolled back and lists residual or uncertain effects | Test: intent recorded even if the backend call fails, reconciler retries                               |
| M5-25 `execution.rerun`: creates a **new** execution against an **explicitly selected immutable version** (default: the same version), new idempotency key, linked via `rerunOf`                               | Test                                                                                                   |
| M5-26 Rate limiting and per-role permission checks on all of the above                                                                                                                                         | RBAC matrix test extended                                                                              |

### WP5.4 Explorer UI (EX-09)

| Task                                                                                                                                                                                                                                                                                              | Detail                               | Acceptance |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ---------- |
| M5-30 Run list: table with filters, status chips, duration, trigger, version, runtime, saved filter presets in the URL                                                                                                                                                                            | Playwright                           |
| M5-31 Run detail layout: header (status, timing, version, runtime, correlation ID, actions cancel/rerun/open workflow at version), **graph view** (read-only canvas of the pinned version), **timeline** (virtualized), **task inspector**, **artifact inspector**                                | e2e                                  |
| M5-32 **Graph overlay** (ST-10 debug overlay): node status badges, elapsed time, retry indicators, branch decisions, skipped nodes, errors per node; joined to the editable graph by node ID but rendered from the separate read-only `executionStore` so live updates never touch editable state | Test: store isolation                |
| M5-33 Timeline: normalized persisted events with sequence, source event ID, `occurredAt`, attempt identity; virtualized for 10,000+ rows; filter by task, class, severity                                                                                                                         | Frame-time test on a 1,000-event run |
| M5-34 Task inspector: attempts, retry history, inputs/outputs on demand (artifacts fetched only when opened), error class, effect type, idempotency key, evaluator results                                                                                                                        | e2e                                  |
| M5-35 Artifact inspector: schema display, redaction markers, copy, download through signed URL, truncation of large JSON with explicit "load more"                                                                                                                                                | Tests                                |
| M5-36 **Debug overlay in the editor** for a chosen run (open run on graph), plus "pin last output as sample" for expression autocomplete (completes M3-72 source "last execution output")                                                                                                         | e2e                                  |
| M5-37 Unknown-outcome and approval panels integrated in the run page (from M4)                                                                                                                                                                                                                    | e2e                                  |
| M5-38 Approval inbox gets live updates                                                                                                                                                                                                                                                            | e2e                                  |

### WP5.5 WebSocket and realtime (EX-10, §18, §19)

| Task                                                                                                                                                                                                                                                                  | Detail                                                                  | Acceptance |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------- |
| M5-40 API Gateway WebSocket API with Lambda handlers: `$connect`, `$disconnect`, `subscribe`, `unsubscribe`, `ping`                                                                                                                                                   | Synth + handler tests                                                   |
| M5-41 **Connection ticket**: short-lived, one-time ticket obtained through the authenticated HTTP API and presented at `$connect`; no long-lived tokens in the URL (use the ticket only; log redaction ensures the query string is not logged)                        | Replay of a used ticket is rejected                                     |
| M5-42 **Subscription authorization**: on each `subscribe`, verify the user's membership, role and access to the execution; store `CONN#id / META` and `SUB#executionId` with identity, authorized execution ID and expiry; subscription index by authorized execution | Cross-tenant subscribe denied (test)                                    |
| M5-43 **Realtime publisher** (consumes `realtime-events` Standard queue fed by the projector): push small deltas carrying the sequence cursor; remove stale connections on `GoneException`; batch posting with bounded concurrency                                    | Test                                                                    |
| M5-44 **Catch-up protocol**: client requests a snapshot plus events after its last cursor, deduplicates, **closes any gap before resuming live updates**; buffer live deltas during catch-up; resume at cursor                                                        | The reconnect test (below)                                              |
| M5-45 Connection lifecycle: 2-hour maximum and 10-minute idle timeout handled by client ping and automatic reconnect with backoff and jitter; UI shows connection state                                                                                               | Playwright with forced disconnect                                       |
| M5-46 **Revocation**: membership or role change deletes affected subscription items and closes the connection; access re-checked at connection refresh                                                                                                                | Test: removed member stops receiving events within the documented bound |
| M5-47 No execution state held only in a WebSocket; closing every socket never changes a run (invariant 3)                                                                                                                                                             | Test                                                                    |
| M5-48 Realtime stack in CDK with throttling and access logs                                                                                                                                                                                                           | Synth test                                                              |

### WP5.6 Observability and operations (EX-11, §18)

| Task                                                                                                                                                                                                                                                            | Detail                                  | Acceptance |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ---------- |
| M5-50 Structured JSON logging everywhere through the `observability` package; `traceparent`, correlation and causation IDs propagated across API, router, executor, evaluator, projector and relay                                                              | Trace continuity test across a full run |
| M5-51 OpenTelemetry instrumentation exporting to X-Ray; CloudWatch dashboards: API error and latency, compiler duration, Step Functions failures and duration, evaluator/executor duration, throttles, DLQ depth, pending outbox, queue age                     | Dashboard JSON in CDK                   |
| M5-52 Alarms: 5xx, DLQ depth > 0, pending outbox age, Lambda throttles, spend; routed to an SNS topic                                                                                                                                                           | Synth test + a fired-alarm drill        |
| M5-53 **Metric hygiene**: no tenant or execution IDs as metric dimensions (they go in logs and traces)                                                                                                                                                          | Unit test on the metric helper          |
| M5-54 Operations view in Studio (Operator role): recent failures and trends, backlog, queue ages, **DLQ inspection** (list messages, reason, safe redrive button that refuses non-idempotent redrive without an explicit verification checkbox and audit entry) | e2e                                     |
| M5-55 Cost metrics: transitions per run (from M4-103), Lambda duration, S3 bytes written per run shown on the run page as "estimated resource consumption"; labelled estimated, not billing                                                                     | UI label test                           |
| M5-56 Log retention set short (default 7 days), PII/secret scan in CI                                                                                                                                                                                           | Scan job                                |

### WP5.7 Performance and polish

| Task                                                                                                                                                                                           | Acceptance                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| M5-60 Measure and record: WebSocket reconnect and catch-up for a 1,000-event run (target 3 s or less); timeline scroll performance; explorer first paint; fill the §07 table "Measured" column | `docs/evidence/m5-realtime-perf.md` |
| M5-61 Virtualize logs; fetch artifacts only on demand                                                                                                                                          | Tests                               |
| M5-62 Empty, loading and error states for every explorer view; accessibility pass (axe + keyboard)                                                                                             | Checklist                           |

### WP5.8 Platform demo

| Task                                                                                                                                                                             | Acceptance                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| M5-70 Record a short demo covering sign-in, authoring with choice + parallel + approval, publish, run, live graph, failure with a mock connector, unknown-outcome review, cancel | `docs/evidence/m5-platform-demo.mp4` (or link) |
| M5-71 Tag `m5` as "platform usable" and write the milestone note                                                                                                                 | Note present                                   |

## 6. Interfaces and contracts frozen

Event envelope and ID scheme, event classes, execution read model items and APIs, WebSocket message protocol (`subscribe`, `snapshot`, `event`, `ack`, `error`), subscription item shapes, artifact access API.

## 7. Security gates (§25 M5)

- WebSocket subscription authorization and **revocation** (M5-42, M5-46).
- **Signed artifact URLs** and redaction (M5-23).
- Connection tickets are one-time and short-lived.
- Metric dimensions contain no tenant or execution IDs.

## 8. Tests and evidence

| Evidence                                                                                                                                   | Where                               |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| **Reconnect catch-up test**: Playwright run with a forced disconnect during a long run; asserts no gaps and no duplicates (exit criterion) | `apps/studio/e2e/reconnect.spec.ts` |
| Ordinal test: four events from one revision have distinct ordered IDs; cursor in the middle of a revision returns no duplicates or gaps    | `packages/events`                   |
| Projector idempotency and re-projection                                                                                                    | Integration                         |
| Revocation and cross-tenant subscribe tests                                                                                                | `apps/api/test/realtime`            |
| Reconnect timing for a 1,000-event run                                                                                                     | `docs/evidence/m5-realtime-perf.md` |
| Demo recording, milestone note, effort log                                                                                                 | `docs/evidence/m5.md`               |

## 9. ADRs

New ADR for event identity and classes (A1 #7), new ADR for the WebSocket protocol and ticket scheme, ADR-008 follow-up (projection items), ADR-016 (parity semantics, starting the normalized model).

## 10. Risks and cut options

| Risk                                                           | Mitigation                                                                                           |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Mapping Step Functions history to a normalized model is fiddly | Keep the normalized model small; test with every fixture; the diagnostic map from M2 is the join key |
| WebSocket reconnect gaps                                       | Build the catch-up protocol and test **before** UI polish                                            |
| Explorer scope creep                                           | Core views first (list, detail, timeline, inspector); filters and presets last                       |

Cut options (spec: cut M5 polish first, never M1 to M4): saved filter presets, DLQ redrive button (keep read-only inspection), cost panel, minimap on the overlay. **Do not cut** the reconnect catch-up test, authorization on subscriptions, or the projector.

## 11. Deliverables checklist

- [ ] Event envelope with `revision:ordinal` IDs, classes, upcasters
- [ ] Projector, read models, access-pattern tests
- [ ] Execution APIs including cancel and rerun
- [ ] Explorer UI with graph overlay, virtualized timeline, task and artifact inspectors
- [ ] WebSocket API with ticket, authorization, revocation, catch-up
- [ ] Observability: logs, traces, dashboards, alarms, operations view
- [ ] Reconnect test and measurements
- [ ] Platform demo recorded
- [ ] Tag `m5` (platform usable)
