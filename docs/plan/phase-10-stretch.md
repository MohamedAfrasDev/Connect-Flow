# Phase M10: Stretch (optional)

**Weeks:** open · **Spec:** §02 (ST-12, ST-13), §03 (MG-13), §04 (EX-13), §22 (setup CLI), §25 (M10 row), §26 (open decisions) · **Back to:** [master plan](README.md)

## 1. Goal and exit criteria

Optional work done only after `v1.0.0` ships (M9). Nothing in M0 to M9 depends on it, and no acceptance criterion in §21 requires it. Each item below is independent, has its own entry criteria and exit test, and can be picked up or dropped on its own. Pick items by portfolio value, not by order.

**Exit (spec):** optional. There is no phase-level exit; each item has its own.

## 2. Rules for stretch work

- Do not start until M9 is tagged and the evidence index is current.
- Each item gets an ADR before code, a short spec addendum (what changes in the frozen spec), and its own tag (`m10-<item>`).
- Never put stretch items on the managed or native critical path. They sit behind feature flags or separate packages.
- Re-check the policy profiles: new capabilities must respect demo-profile limits.
- Update the effort log; do not present stretch capabilities as part of v1.0 claims.

## 3. Candidate items

Ordered by suggested value to cost.

### S1. Guided setup CLI (EX-14 stretch, §22)

| Item  | Detail                                                                                                                                                                                   |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Why   | Lowers the BYOC barrier; the spec lists it as the M10 item                                                                                                                               |
| Scope | `npx connectflow setup` automating preflight, parameter prompts (region, preset, profile), budget creation prompt, deploy, seed and a first-run smoke test; non-interactive flags for CI |
| Entry | M9 scripts stable                                                                                                                                                                        |
| Exit  | A reader goes from clone to a seeded running stack with one command in a clean account; recorded; no new required acceptance                                                             |
| Risks | Duplicating script logic: make the CLI a thin wrapper over `scripts/*`                                                                                                                   |

### S2. Additional connectors (after M8, §26 open decision)

| Item       | Detail                                                                                                                           |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Candidates | Slack (or GitHub, whichever was not built in M4), email (SES), a database connector (constrained, read-only first)               |
| Scope      | Each through the connector SDK, contract test kit, SSRF guard where applicable, effect type declared, credentials via the broker |
| Entry      | Connector authoring guide; decision on which to add                                                                              |
| Exit       | Contract suite green, security review per connector (scopes, rate behaviour, injection), manifest in the registry                |
| Note       | Not exposed to public demo sign-ups unless reviewed against the demo profile                                                     |

### S3. Collaborative editing (ST-13, §26 open decision after M5)

Decide among: skip, **presence only**, or full CRDT.

| Item             | Detail                                                                                                                                                                                                                                                                                                          |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope (presence) | Cursors/selection of other editors via the existing WebSocket API; no shared document                                                                                                                                                                                                                           |
| Scope (full)     | Yjs document for the draft, collaborative draft state **separated from published state**, comments, awareness; persistence of Yjs updates in DynamoDB/S3 with periodic compaction; authorization per document; reconciliation with the `expectedRevision` model so the compiler still reads one pinned revision |
| Entry            | Studio command engine stable; decision recorded; performance headroom from M3/M8 measurements                                                                                                                                                                                                                   |
| Exit             | Two browsers edit one draft without losing commands; offline edits merge; no collaborative state leaks into published versions; cross-tenant access to documents denied                                                                                                                                         |
| Risks            | Largest stretch item; interacts with undo/redo (per-user undo manager) and autosave semantics                                                                                                                                                                                                                   |

### S4. Weighted fairness scheduling (EX-13)

| Item  | Detail                                                                                                                                             |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope | Replace `readyAt` ordering within the tenant cap with weighted fair queueing across tenants/executions; configurable weights in the policy profile |
| Entry | M8 contention benchmark showing the v1 behaviour (needs benchmark evidence per spec)                                                               |
| Exit  | Re-run the multi-tenant contention workload: lower variance in per-tenant wait time without throughput loss; chaos and capacity tests still pass   |

### S5. Compensation (Saga) patterns (EX-13)

| Item  | Detail                                                                                                                                                                                                                                                                                  |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope | Compensation blocks attached to tasks, executed in reverse order on failure/cancel for completed tasks; IR extension (new IR version with upcaster), reducer transitions, ASL lowering for managed; **honest limits**: compensation is a new forward action, never a rollback guarantee |
| Entry | IR v2 design note, parity impact assessed                                                                                                                                                                                                                                               |
| Exit  | Parity tests for compensation on both runtimes; unknown-outcome interplay specified                                                                                                                                                                                                     |

### S6. Bounded replay simulation (EX-13)

| Item  | Detail                                                                                                                                                                   |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Scope | Operator tool that replays a recorded native execution from events with a modified plan or policy in a sandbox to predict behaviour; **never reissues external effects** |
| Exit  | Simulation of a recorded run reproduces recorded outcomes; modified-plan simulation runs with all connectors stubbed                                                     |

### S7. Advanced debugging (ST-12)

| Item       | Detail                                                                                                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Scope      | Breakpoints and controlled step execution in **native debug sessions** only; pause points at task boundaries; debug sessions are separate executions with a `debug` flag, consent for external writes, auto-expiry |
| Constraint | Arbitrary pause semantics are not assumed across runtimes (§04); managed runtime shows "unsupported" in the capability matrix                                                                                      |
| Exit       | Step through a run in the Studio; resume and cancel work; invariants (single owner, persisted transitions) preserved                                                                                               |

### S8. Sub-workflows and composition (MG-13)

| Item  | Detail                                                                                                                                                                                                                                   |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope | Reusable sub-workflows with explicit input and output contracts and **version pins**; compiler inlines or invokes by deployment reference; scope rules updated (outputs visible only through the contract); cycle check across workflows |
| Exit  | Parent pinned to child version; publishing a new child never changes a running parent; parity on both runtimes                                                                                                                           |

### S9. Public REST and OpenAPI layer (§08)

| Item  | Detail                                                                                                                                                                                                |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope | Generate REST routes and an OpenAPI document over the same services (for example `trpc-to-openapi` or hand-written thin handlers), API keys with scopes for external systems, stable `/v1` versioning |
| Exit  | Contract tests; cold-start budget (A2) respected; same authorization path as tRPC                                                                                                                     |

### S10. Frontend scale targets

| Item  | Detail                                                                                                                                                                       |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope | Attempt the 500-node frame time (P95 50 ms), 300 ms validation, and, separately, 1,000-node and 1,000-run/1,000-transitions-per-second claims **only with new measurements** |
| Exit  | Updated measured columns; if missed, state so                                                                                                                                |

## 4. Selection guidance

Suggested order if time remains: **S1 (setup CLI)** for demo friendliness, **S2 (one more connector)** for breadth, **S4 (fairness)** because it directly uses M8 evidence, then **S3 (collaboration)** if the portfolio needs a visible wow factor. Everything else is optional depth.

## 5. Per-item checklist template

- [ ] ADR and spec addendum written
- [ ] Feature flag or isolated package
- [ ] Tests (unit, contract, parity or chaos where relevant)
- [ ] Security review against the demo profile
- [ ] Evidence note and effort log row
- [ ] README feature list updated without overstating
- [ ] Tag `m10-<item>`
