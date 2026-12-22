# ConnectFlow: Master Implementation Plan

Source of truth: [`docs/specification.md`](../specification.md) (Engineering Specification v1.3 + amendments A1 and A2, frozen). This plan turns that specification into eleven phases (M0 to M10). Each phase has its own document listing everything built in it. Where this plan and the spec disagree, the spec wins, except for the reconciliations in section 2, which are explicit decisions.

Section numbers written as §NN refer to numbered sections of `docs/specification.md`.

---

## 1. What we are building (one paragraph)

A visual workflow platform. A developer draws a typed graph in a Next.js Studio. A deterministic compiler validates it and lowers it to a runtime-independent block-structured IR. The IR is compiled to AWS Step Functions Standard (the default, built first) or to a plan for an experimental serverless native runtime (built last, opt-in, cuttable). Everything runs on usage-based AWS services (Lambda, DynamoDB, SQS, EventBridge, S3, Cognito, KMS) with no always-on compute. The deliverable is a usable platform plus evidence: tests, chaos logs, benchmarks and ADRs.

Priority labels (§01): **Core** = usable platform, **Flagship** = portfolio showcase, **Experimental** = native runtime investigation, **Stretch** = deferred.

---

## 2. Current repository state and reconciliations

The repo is a fresh `create-turbo` scaffold plus `docs/specification.md`.

| Found                                                                  | Spec target (§25) | Decision                                                                                                                                                                                                      |
| ---------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm workspaces, `package-lock.json`, `devEngines.packageManager = npm` | pnpm workspaces   | **D-1: migrate to pnpm in M0** (spec, CI, and every `pnpm ...` command in §23 assume it). Remove `package-lock.json`, add `pnpm-workspace.yaml`, set `packageManager`.                                        |
| `apps/web` (Next 16, React 19)                                         | `apps/studio`     | Rename to `apps/studio` in M0.                                                                                                                                                                                |
| `apps/docs` (second Next app)                                          | not in layout     | Delete in M0. Documentation lives in the root `docs/` folder as markdown.                                                                                                                                     |
| `packages/ui`, `packages/eslint-config`, `packages/typescript-config`  | not listed        | Keep. `ui` becomes the shared shadcn/Radix component package, the two configs are used by every package.                                                                                                      |
| TypeScript 7.0.2, Node >= 24                                           | not specified     | Keep. M0 verifies Vitest, CDK, tRPC and Next work with it, and records the result in the verification log. If one does not, pin the TypeScript version the toolchain needs for that package and write an ADR. |
| Turborepo                                                              | Turborepo         | `AGENTS.md` requires reading the installed turbo docs (`node_modules/turbo/docs/README.md`) before touching `turbo.json`. Do this first in M0.                                                                |
| No `apps/api`, `infra/`, `scripts/`, 12 domain packages                | listed in §25     | Created in M0.                                                                                                                                                                                                |

Other decisions fixed at plan time (each gets an ADR in M0):

| ID  | Decision                                                                                                                                                                                      | Rationale                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| D-2 | Local emulation: in-memory adapters for unit tests and local mode, DynamoDB Local + ElasticMQ (SQS) + MinIO (S3) in Docker for integration tests, a personal sandbox stack for real-AWS tests | Matches §23. Avoids LocalStack licensing and drift.                        |
| D-3 | tRPC v11 on one Lambda via the AWS Lambda adapter, plain handlers for webhooks, approvals, OAuth callbacks (§08, A2)                                                                          | ADR-021.                                                                   |
| D-4 | Cognito + hosted-UI-free custom forms using Amplify Auth client or `amazon-cognito-identity-js`; the API verifies JWTs itself                                                                 | Keeps the auth UI inside the Studio design system.                         |
| D-5 | Expression language: custom Pratt grammar, not JSONata (§26 open decision, due before M1 exit)                                                                                                | Full control of semantics and bounds. Record as ADR-022.                   |
| D-6 | Studio state: command-pattern store with undo on Zustand (§26 open decision, due at start of M3)                                                                                              | Spec already requires a command engine as the only graph mutator. ADR-023. |
| D-7 | Region default `ap-southeast-1`, configurable (§06)                                                                                                                                           | As spec.                                                                   |

### Spec inconsistencies noticed while planning

Flagged so they do not surprise anyone later. None changes the plan, each has a resolution.

1. Title says v1.1, body says v1.3 + A1/A2. Treat the body as authoritative. Rename the title when `docs/specification.md` is moved to `docs/specification.md` in M0.
2. §25 prose says "M7 is the final audit", the gate table and milestone table say M8. **Use M8.**
3. The appendix row "Build order: native first" is superseded by ADR-004 (managed first).
4. §22 says a setup CLI is "M10"; §04 EX-14 says the CLI is stretch. **M10 = stretch.**
5. §12 says Step Functions state machine names derive from workflow ID, version, compiler version and hash (names are length-limited, 80 chars). A1 #3 instead says one logical state machine per workflow with numbered versions. **Follow A1 #3** (one state machine per workflow, versions published, hash in the version description) and keep the deterministic-name rule only for the per-workflow state machine and for execution names.

---

## 3. Phase map

Durations are the spec's estimates at 15 to 20 hours per week (§25). Cumulative weeks assume phases run strictly in order.

| Phase | Name                                  | Doc                                              | Weeks  | Cumulative | Exit criterion (from spec)                                                                                                        |
| ----- | ------------------------------------- | ------------------------------------------------ | ------ | ---------- | --------------------------------------------------------------------------------------------------------------------------------- |
| M0    | Foundation                            | [phase-00](phase-00-foundation.md)               | 2 to 3 | 2 to 3     | A fresh clone deploys an empty stack and passes CI                                                                                |
| M1    | Language, graph model and IR          | [phase-01](phase-01-language-graph-ir.md)        | 4 to 5 | 6 to 8     | Valid and invalid corpora pass; `E-STRUCT-001` and `W-TYPE-UNKNOWN` covered; spike runs a sequence, a choice and a parallel block |
| M2    | Step Functions compiler and thin flow | [phase-02](phase-02-step-functions-thin-flow.md) | 3 to 4 | 9 to 12    | A workflow runs end to end on Step Functions; the lost-response publication test passes                                           |
| M3    | Studio and publishing                 | [phase-03](phase-03-studio-publishing.md)        | 5 to 6 | 14 to 18   | Author, publish and run a workflow from the browser                                                                               |
| M4    | Connectors and credentials            | [phase-04](phase-04-connectors-credentials.md)   | 3 to 4 | 17 to 22   | Credential and SSRF suites pass; an approval survives a long wait                                                                 |
| M5    | Explorer and realtime                 | [phase-05](phase-05-explorer-realtime.md)        | 3 to 4 | 20 to 26   | Reconnect catch-up test passes; a usable platform demo is recorded                                                                |
| M6    | Experimental native runtime           | [phase-06](phase-06-native-runtime.md)           | 7 to 9 | 27 to 35   | Required experimental capabilities pass; the replay test passes                                                                   |
| M7    | Failure recovery and parity           | [phase-07](phase-07-recovery-parity.md)          | 3 to 4 | 30 to 39   | Chaos experiments recorded; parity suite passes on a defined workflow set                                                         |
| M8    | Security audit and benchmarks         | [phase-08](phase-08-security-benchmarks.md)      | 3 to 4 | 33 to 43   | Raw results, hypotheses answered honestly, a runtime selection guide                                                              |
| M9    | Delivery                              | [phase-09](phase-09-delivery.md)                 | 2 to 3 | 35 to 46   | Fresh-account deploy and teardown recorded                                                                                        |
| M10   | Stretch                               | [phase-10](phase-10-stretch.md)                  | open   | n/a        | Optional                                                                                                                          |

Plan on 38 to 44 weeks.

### Milestone gates

- **Usable platform after M5.** M0 to M5 is the managed path. If the native runtime slips, the product still ships.
- **Cut lines (§25).** Cut from the experimental runtime first (M6 and M7 capabilities beyond the required list), then from M5 polish. **Never cut the managed path (M1 to M5) or the M8 audit.**
- Every milestone ends with: a tagged release (`m0` ... `m9`), updated ADRs, and a short written note of what was measured, filed in `docs/evidence/`.

### Dependency graph

```
M0 -> M1 -> M2 -> M3 -> M4 -> M5 ==> (platform usable)
                   \________/        \
                    (M3 and M4 share   M6 -> M7 -> M8 -> M9 -> M10
                     the connector      (native)           (audit,   (delivery)
                     registry)                              bench)
```

Real dependencies worth knowing:

- M2 needs the **IR freeze** from M1.
- M3 needs the compiler (M1) running in a browser Web Worker, so M1 keeps the compiler and expressions packages free of Node-only APIs.
- M4 approvals and unknown-outcome recovery change the ASL generator written in M2.
- M5 event identity (`revision:ordinal`) must be settled before the projector is built, and M6 reuses the same projector and event envelope.
- M6 reuses the outbox relay and the shared connector SDK, so both are written once, in M2 and M4.
- M8 needs both runtimes deployed with the Experimental preset.

---

## 4. Scope matrix: every feature ID to its phase

### Studio (§02)

| ID    | Priority | Capability                      | Built in                                                             | Notes                                        |
| ----- | -------- | ------------------------------- | -------------------------------------------------------------------- | -------------------------------------------- |
| ST-01 | Core     | Canvas                          | M3                                                                   |                                              |
| ST-02 | Core     | Node library                    | M3                                                                   | Static registry in M3, registry-driven in M4 |
| ST-03 | Core     | Inspector                       | M3                                                                   | Credential selector wired in M4              |
| ST-04 | Core     | Typed ports and structure rules | M1 (rules), M3 (live UI)                                             | `E-STRUCT-001`, `W-TYPE-UNKNOWN`             |
| ST-05 | Core     | Draft lifecycle                 | M2 (API, optimistic revision), M3 (autosave, IndexedDB, conflict UI) |                                              |
| ST-06 | Core     | Validation                      | M1 (compiler), M3 (worker, problems panel)                           |                                              |
| ST-07 | Flagship | Expression editor               | M1 (language), M3 (Monaco)                                           |                                              |
| ST-08 | Flagship | Editor history                  | M3                                                                   |                                              |
| ST-09 | Flagship | Graph layout                    | M3                                                                   |                                              |
| ST-10 | Flagship | Debug overlay                   | M5                                                                   |                                              |
| ST-11 | Flagship | Version diff                    | M1 (semantic diff), M3 (UI)                                          |                                              |
| ST-12 | Stretch  | Advanced debugging              | M10                                                                  |                                              |
| ST-13 | Stretch  | Collaboration (Yjs)             | M10                                                                  |                                              |

### Management and integrations (§03)

| ID    | Priority | Capability           | Built in                                                                    |
| ----- | -------- | -------------------- | --------------------------------------------------------------------------- |
| MG-01 | Core     | Identity and tenants | M3                                                                          |
| MG-02 | Core     | Workflow library     | M3                                                                          |
| MG-03 | Core     | Publishing           | M2 (backend), M3 (UI)                                                       |
| MG-04 | Core     | Version history      | M2 (records), M3 (UI, republish)                                            |
| MG-05 | Core     | Manual trigger       | M2                                                                          |
| MG-06 | Core     | Webhook trigger      | M2                                                                          |
| MG-07 | Flagship | Scheduled trigger    | M4                                                                          |
| MG-08 | Core     | Credentials          | M4                                                                          |
| MG-09 | Flagship | Connector framework  | M2 (minimal contract), M4 (full SDK)                                        |
| MG-10 | Flagship | Starter connectors   | M2 (JSON transform, mock order API), M4 (HTTP, S3, one of GitHub or Slack)  |
| MG-11 | Flagship | Import and export    | M3                                                                          |
| MG-12 | Flagship | Audit and roles      | M3 (roles, audit records), M4 (credential audit), M7 (reconciliation audit) |
| MG-13 | Stretch  | Sub-workflows        | M10                                                                         |

### Execution and operations (§04)

| ID    | Priority     | Capability                | Built in                                                         |
| ----- | ------------ | ------------------------- | ---------------------------------------------------------------- |
| EX-01 | Core         | Managed runtime           | M2                                                               |
| EX-02 | Experimental | Native runtime            | M6                                                               |
| EX-03 | Core         | Sequence and choice       | M2                                                               |
| EX-04 | Flagship     | Parallel and join         | M2 (ASL), M6 (native)                                            |
| EX-05 | Flagship     | Bounded iteration         | M2 (ASL Map), M6 (native expansion)                              |
| EX-06 | Flagship     | Wait and approval         | M2 (Wait), M4 (approval), M6 (native timers and approvals)       |
| EX-07 | Core         | Retries and timeouts      | M2 (ASL Retry), M6 (native retry)                                |
| EX-08 | Experimental | Recovery and cancellation | M6 (core), M7 (sweeps, unknown outcome, chaos)                   |
| EX-09 | Core         | Execution explorer        | M2 (minimal viewer), M5 (full)                                   |
| EX-10 | Flagship     | Live updates              | M5                                                               |
| EX-11 | Flagship     | Operations                | M5 (dashboards, DLQ view), M7 (native sweeps metrics), M8 (cost) |
| EX-12 | Flagship     | Runtime comparison        | M7 (parity), M8 (comparison UI and report)                       |
| EX-13 | Stretch      | Advanced policies         | M10                                                              |
| EX-14 | Flagship     | BYOC distribution         | M0 (preflight, presets), M9 (deploy, cleanup, demo)              |

---

## 5. Where each invariant, risk and acceptance criterion lands

### Architectural invariants (§05)

| #   | Invariant                                               | Introduced                       | Proven by                                         |
| --- | ------------------------------------------------------- | -------------------------------- | ------------------------------------------------- |
| 1   | One orchestration owner per execution                   | M2 (router pins runtime)         | M7 parity and chaos                               |
| 2   | Published versions, artifacts, deployments immutable    | M2                               | Lost-response and connector-v2-mid-run tests (M2) |
| 3   | No execution depends on a browser connection            | M2                               | M5 reconnect test                                 |
| 4   | No state only in memory; transitions persisted first    | M6                               | Replay test (M6)                                  |
| 5   | Queue delivery is not the source of truth               | M2 (execution-requests), M6      | Chaos duplicates (M7)                             |
| 6   | Explicit side-effect policy per external operation      | M2 (effect types), M4 (enforced) | M4 unknown-outcome test                           |
| 7   | Tenant-scoped authorization everywhere                  | M0 (repo interface), M3          | M3 and M8 cross-tenant suites                     |
| 8   | Read models are projections, re-validated before action | M2                               | M5 projector tests                                |
| 9   | Leases and fences protect internal state only           | M6                               | M6 stale-result tests, M7 chaos                   |

### Acceptance criteria (§21) to phase

| Area                                | First passes in                                        | Final evidence in                         |
| ----------------------------------- | ------------------------------------------------------ | ----------------------------------------- |
| Compiler                            | M1                                                     | M2 (golden ASL), M6 (golden native plans) |
| Typing                              | M1 (compile), M2 (runtime `SCHEMA_VIOLATION`)          | M7 parity                                 |
| Expressions (three hosts identical) | M1 (corpus), M2 (evaluator Lambda), M6 (native worker) | M7 differential run                       |
| Reducer                             | M6                                                     | M7                                        |
| Idempotency                         | M2 (webhook, start)                                    | M7 chaos                                  |
| Leases and fencing                  | M6                                                     | M7                                        |
| Timers                              | M6                                                     | M7                                        |
| Capacity                            | M6                                                     | M7 (race, drift), M8 (under load)         |
| Security                            | M3, M4, M5, M6 (per gate)                              | M8 audit                                  |
| Realtime                            | M5                                                     | M5                                        |
| Runtime parity                      | M7                                                     | M8                                        |
| Cost                                | M8                                                     | M8                                        |
| Deployment                          | M0 (empty stack)                                       | M9 (fresh account)                        |

### Amendment A1 and A2 "resolve before" schedule (§Appendix)

| Item                                                             | Resolve before                            | Phase doc where it is handled |
| ---------------------------------------------------------------- | ----------------------------------------- | ----------------------------- |
| Deployment versioning (A1 #3) and managed concurrency (A1 #4)    | Start of M2                               | M2                            |
| Side-effect policy / retry matrix (A1 #5)                        | First non-idempotent connector (M2 to M4) | M2 design, M4 enforcement     |
| Managed unknown-outcome recovery (A1 #6)                         | M4 closes                                 | M4                            |
| Managed reconciliation                                           | M4 closes                                 | M4                            |
| Event identity `revision:ordinal` (A1 #7)                        | Start of M5                               | M5                            |
| Preset isolation (A1 #8)                                         | M0, and again at M6                       | M0, M6                        |
| Capacity reservations (A1 #1), consolidated state tables (A1 #2) | Start of M6                               | M6                            |
| API framework tRPC, cold-start budget, CI import checks (A2)     | M0                                        | M0                            |

---

## 6. Target repository layout

```
apps/
  studio/            Next.js Studio (renamed from apps/web)
  api/               tRPC control API + plain HTTP handlers (Lambda)
packages/
  graph-model/       workflow graph types, Zod schemas, canonical hash, semantic diff      (pure)
  ir/                block-structured IR types, serializer, hash                          (pure)
  expressions/       tokenizer, parser, validator, bounded evaluator                      (pure)
  compiler/          stages, diagnostics, BackendCompiler interface                       (pure)
  reducer/           transition tables + pure reduce/apply                                (pure)
  connector-sdk/     connector contract, registry, HTTP client, test kit, mock connectors
  backend-managed/   IR to ASL, deployment handler logic, evaluator Lambda client         (AWS SDK)
  backend-native/    NativeCompiler, command handlers, leases, timers, capacity           (AWS SDK)
  events/            EventEnvelope, schemas, upcasters, outbox helpers                    (AWS SDK in adapters only)
  policy/            policy profiles, quotas, kill switch
  persistence/       key builders, OrgScope, repository ports, in-memory adapters (added in M0, ADR-025)
  observability/     logger with redaction, tracing, metrics helpers
  testkit/           graph generators, fixtures, chaos helpers
  ui/                shared shadcn/Radix components (existing)
  eslint-config/     (existing)
  typescript-config/ (existing)
infra/
  cdk/               stacks per concern, presets managed / experimental
scripts/             preflight, deploy, seed, cleanup, chaos, bench
docs/
  plan/              this plan
  adr/               ADR-001 ... ADR-0NN
  runbooks/          operational runbooks
  evidence/          test reports, chaos logs, benchmark exports, milestone notes
  specification.md   DOC.md moved here in M0
```

**Dependency rule (§25).** `reducer`, `expressions`, `ir`, `graph-model` and `compiler` are pure and never import AWS SDKs. AWS access lives only in `backend-*`, `events` adapters, `connector-sdk` runtime adapters and `api`. CI enforces it (lint rule + import check, A2). Handlers import no HTTP-specific code in services, and services import no AWS SDK.

---

## 7. Cross-cutting conventions (apply in every phase)

### Definition of done for any task

1. Code in the right package, respecting the dependency rule.
2. Unit tests (Vitest); property tests (fast-check) for anything algorithmic; contract tests for any schema or event shape.
3. Types pass (`pnpm check-types`), lint passes with zero warnings, formatting applied.
4. No secrets, payloads or tokens in logs (log-scan test where relevant).
5. Every tenant-owned resource reached through the tenant-scoped repository.
6. If behavior is a spec guarantee, a named test or experiment maps to it (§21).
7. ADR written or updated if a decision was made or changed.

### Test pyramid (§21)

Unit (Vitest) > property (fast-check) > contract > integration (DynamoDB Local / sandbox AWS) > e2e (Playwright) > load (k6) > fault injection (`pnpm chaos`). CI shows coverage for the pure packages.

### Branching, tagging, releases

Trunk-based with short feature branches and PRs. Conventional commits. Tag `m0` to `m9` at each exit. Dev deploys on merge to `main` (from M0 CI), demo deploys only after integration and e2e pass.

### Security gates (§25)

Security is built in the phase that introduces the capability. Each phase doc lists its gates. M8 is the audit, never the first implementation.

### Cost discipline (§24)

Before the first real deploy in M0: AWS Budget alerts at 25, 50, 80 percent, a billing alarm, `platform:stack` tag on every resource, short log retention, kill-switch flag. Benchmarks run in bounded campaigns with spend recorded before and after.

### Documentation cadence

Each phase ends with: milestone note in `docs/evidence/mN.md` (deliverables, decisions, dependencies, tests, measured exit criteria, demonstrable evidence), ADR updates, and the spec "Measured" columns filled where a measurement was taken (§07, §21).

### Phase document template

Every phase doc has: Goal and exit criteria, Scope in, Scope out, Spec references, Entry criteria, Work packages (numbered tasks with acceptance), Interfaces and contracts frozen, Security gates, Tests and evidence, ADRs, Risks and cut options, Deliverables checklist.

---

## 8. Open decisions timeline (§26)

| Decision                    | Options                                 | Decide at                      | Plan default                     |
| --------------------------- | --------------------------------------- | ------------------------------ | -------------------------------- |
| Package manager             | npm vs pnpm                             | M0 start                       | pnpm (D-1)                       |
| Expression language surface | JSONata-like vs custom grammar          | Before M1 exit                 | Custom (D-5)                     |
| Studio state library        | Zustand slices vs command-pattern store | Start of M3                    | Command-pattern on Zustand (D-6) |
| Collaborative editing       | Skip, Yjs presence, full CRDT           | After M5, only if time remains | Skip until M10                   |
| Additional connectors       | Slack, email, database                  | After M8                       | M10                              |
| Multi-region                | Out of scope                            | Not planned                    | Document a restore drill         |
| Untrusted code execution    | Deferred                                | Not planned                    | Out of scope                     |

## 9. Facts to re-verify at the start of M0

Record each result with date and source link in `docs/evidence/m0-verification-log.md`: DynamoDB transaction limits (100 items, 4 MB), Streams retention (24 h), EventBridge Scheduler precision, API Gateway WebSocket limits (2 h connection, 10 min idle), Step Functions Standard history (25,000 events) and payload (256 KiB) limits, SQS visibility timeout and FIFO deduplication window (5 min), new-account Lambda concurrency quota, current prices (Step Functions transitions, DynamoDB, Lambda, SQS, KMS), and that the chosen region offers every service used.

## 10. Risks across the whole plan

| Risk                                          | Impact           | Mitigation                                                                                                 |
| --------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------- |
| Native runtime (M6) overruns                  | Schedule         | Managed path is complete without it; cut beyond required capabilities first (§25)                          |
| IR turns out not to be runtime-independent    | Rework after M2  | M1 reducer spike before IR freeze                                                                          |
| Studio performance on large graphs            | Demo quality     | Benchmark 100 nodes in M3, memoized nodes, workers; 500 nodes stays a stretch target                       |
| AWS credit ($150) exhausted                   | Cannot benchmark | Budgets, kill switch, bounded campaigns, teardown scripts (§24)                                            |
| Low Lambda concurrency quota on new account   | Deploy fails     | Preflight, `useReservedConcurrency=false` mode (§22)                                                       |
| Scope creep into connectors/AI/collab         | Delay            | Spec scope exclusions; Stretch label strictly enforced                                                     |
| TypeScript 7 / Next 16 / Node 24 tooling gaps | Early friction   | M0 compatibility check and pins with ADR                                                                   |
| Solo-builder time estimates wrong             | Dates slip       | Re-estimate at each tag using measured hours; effort log doubles as the §21 "implementation effort" metric |

Start the effort log at M0: record hours per milestone and per major component. It is an input to the final runtime trade-off table.
