# Phase M4: Connectors and Credentials

**Weeks:** 3 to 4 (cumulative 17 to 22) · **Spec:** §03 (MG-07 to MG-10), §04 (EX-06), §11 (connector SDK), §12 (managed retry semantics, callbacks), §17 (errors, approvals, long waits), §19 (credentials, SSRF, IAM), A1 #5 and #6, §25 (M4 row and gates) · **Back to:** [master plan](README.md)

## 1. Goal and exit criteria

Turn the placeholder connector layer into the real, reusable SDK. Credentials become a complete, encrypted lifecycle. The platform can reach the outside world safely through the HTTP connector, run starter connectors, wait for human approvals, fire on a schedule, and handle ambiguous outcomes on the managed backend with a defined operator workflow.

**Exit (spec):** credential and SSRF suites pass; an approval survives a long wait.

Also required before this phase closes: managed reconciliation and managed unknown-outcome recovery (A1 #6, "Resolve before M4 closes").

## 2. Scope in

Connector SDK (full), credential service and secret broker, KMS envelope encryption, OAuth with single-flight refresh, HTTP connector with the SSRF guard, S3 connector, one OAuth connector (GitHub or Slack), hardening of JSON transform and mock order API, approvals (managed callback pattern, inbox), scheduled triggers, draft test-node execution, unknown-outcome handling for the managed backend, complete managed reconciliation, connector management UI.

## 3. Scope out

Connector marketplace, user-supplied connector code, additional connectors beyond one OAuth + S3 + HTTP (M10), native approvals (M6), WebSocket delivery of approval requests (M5; the inbox polls in M4).

## 4. Entry criteria

M3 exit. The inspector has a disabled credential selector ready to enable. Connector manifests already exist from M2.

## 5. Work packages

### WP4.1 Connector SDK (MG-09, §11)

| Task | Detail | Acceptance |
| --- | --- | --- |
| M4-01 Connector registry: versioned manifests loaded at build time; **connector versions immutable once published** (Lambda version ARN pinned alongside the workflow version) | Test: republishing the same version number with different code is refused |
| M4-02 `ConnectorContext` final shape: `executionId`, `taskInstanceId`, stable `idempotencyKey`, `credentials` provider (returns scoped auth for a named reference, never raw secret material to connector code except through an auth provider), controlled HTTP client, redacted logger, `AbortSignal`. **The SDK never exposes raw credentials** (§25 M4 gate): auth providers inject headers on the client's behalf | Test: connector code cannot read the secret string |
| M4-03 Authentication providers: API key, bearer token, OAuth 2.0 (authorization code), AWS IAM (for the S3 connector via a constrained role) | Provider unit tests |
| M4-04 Error normalizer mapping provider errors to the platform classes (§17): invalid input/schema violation (no retry), authentication (fail and request credential repair), rate limit (retry after indicated delay), temporary (backoff + jitter), safe operation timeout (retry for read and idempotent write), ambiguous non-idempotent (UNKNOWN_OUTCOME) | Table-driven tests |
| M4-05 Rate-limit policy: per-connector, per-tenant counter item for connectors flagged `rateLimited` (§14 connector boundary); `Retry-After` honoured | Concurrency test |
| M4-06 Pagination utilities and bounded response handling | Tests |
| M4-07 Execution telemetry hooks (duration, outcome, attempt, bytes) via the `observability` package | Metrics emitted; no tenant IDs as dimensions |
| M4-08 **Connector test kit**: contract suite every connector must pass (schema validation, timeout, abort, error classes, idempotency key stability, redaction), fake server, recorded fixtures | Applied to all built-in connectors |
| M4-09 Connector manifests served to Studio through an API (`connector.list`) so the node library and inspector forms become registry-driven | Library shows manifest-defined nodes |
| M4-10 Document how to write a connector (`docs/connectors/authoring.md`) | Doc present |

### WP4.2 Credentials (MG-08, §19)

| Task | Detail | Acceptance |
| --- | --- | --- |
| M4-20 **Envelope encryption**: generate a data key under the environment's customer-managed KMS key, encrypt the credential with an established authenticated-encryption library (AES-256-GCM via Node crypto or AWS Encryption SDK), protect the data key with KMS using an **encryption context** naming organization and credential ID, store ciphertext, encrypted data key, version, status in `ORG#id / CRED#id`. **No custom cryptographic primitives** | Decrypt with a wrong encryption context fails (test) |
| M4-21 Credential API (`credential.create/list/test/rotate/revoke/delete`): responses never contain plaintext; list shows metadata and status only; "last four" optional field computed at write time | Response scan test |
| M4-22 Connection test: run a connector-defined test operation, report success/failure without logging secrets | Test |
| M4-23 **Rotation**: new credential version, old version valid for a short grace period, then retired | Test of grace window |
| M4-24 **Revocation**: mark status REVOKED; **workers check status at the start of every attempt** (executor Lambda) so revocation propagates immediately for new attempts | Test: revoke then next attempt fails with an authentication-class error |
| M4-25 **Secret broker**: the only code path that decrypts. Runs inside the executor Lambda with an IAM policy granting `kms:Decrypt` only with the encryption-context condition keys; the control API role cannot decrypt | IAM policy test via simulator |
| M4-26 **OAuth flow** (plain HTTP routes): start (signed `state`, PKCE where supported), callback (validates state and org), store tokens as a credential, scopes shown to the user | Tests with a fake provider |
| M4-27 **Single-flight OAuth refresh** (§19): the refresher takes a short conditional lease on the credential item, writes new tokens with a version condition, other callers re-read instead of refreshing | Race test: 20 concurrent callers cause 1 refresh |
| M4-28 Credential UI: list, create (API key, bearer, OAuth connect), test, rotate, revoke, delete; inspector credential selector enabled and filtered by connector auth type | e2e |
| M4-29 Audit records for credential create, rotate, revoke, delete, OAuth connect (MG-12) | Test |
| M4-30 **Log scan test**: run the full integration suite with canary secrets and assert no canary appears in any log, event, artifact or API response | CI job |

### WP4.3 HTTP connector and SSRF guard (§19)

| Task | Detail | Acceptance |
| --- | --- | --- |
| M4-40 Destination policy: per-organization allowlist of domains (from the policy profile and org settings); demo profile: HTTPS only and a fixed allowlist | Policy tests |
| M4-41 **SSRF guard**: resolve DNS once; reject loopback, private (RFC1918), link-local including `169.254.169.254`, unique-local IPv6, carrier-grade NAT (`100.64.0.0/10`), and IPv4-mapped IPv6 forms; connect to **that exact IP** keeping `Host` and TLS SNI (custom `lookup`/dispatcher); repeat the whole check on every redirect, maximum 3; response size bound; request timeout | Full SSRF suite (below) |
| M4-42 Header hygiene: strip or reject caller-set `Host`, cloud-metadata headers; on cross-origin redirect drop `Authorization` | Tests |
| M4-43 Bounded request and response sizes, content-type allowlist for body parsing; bodies parse to `unknown` type by default (§10) | Tests |
| M4-44 **SSRF test suite**: private ranges, metadata address, decimal/hex/octal IP encodings, IPv6 forms, redirect to private, redirect chains > 3, DNS rebinding fixture (a resolver returning a public IP then a private IP), userinfo in URL, non-HTTP schemes | All blocked; suite runs in CI against a local fixture server |

### WP4.4 Starter connectors (MG-10)

| Task | Detail | Acceptance |
| --- | --- | --- |
| M4-50 JSON transform and mock order API hardened with the SDK contract suite (already in M2) | Contract suite green |
| M4-51 **S3 connector**: constrained bucket and prefix per organization, constrained role, no caller-supplied ARN; actions: put object, get object, list prefix | Test: cannot escape the prefix (`../`, absolute keys) |
| M4-52 **One OAuth connector** (choose GitHub or Slack at M4 start; plan default: Slack `chat.postMessage` for non-idempotent-write demonstration or GitHub `create issue` for non-idempotent write): OAuth scopes, rate responses, validated actions, effect type recorded | Integration test against a sandbox account or a recorded fake |
| M4-53 Optional second OAuth connector only if time allows (cut first) | n/a |

### WP4.5 Side-effect policy enforcement (A1 #5)

| Task | Detail | Acceptance |
| --- | --- | --- |
| M4-60 Enforce the **retry decision matrix** in compiler capability analysis and runtime classification: operation provably never started: safe to retry; read failed: retry per policy; idempotent write failed: retry with the same key; non-idempotent definitive failure with no effect: retry only if the connector permits; undeterminable: UNKNOWN_OUTCOME, no automatic retry | Matrix test per row |
| M4-61 Provider idempotency key support recorded per connector (`providerHonoursIdempotencyKey`); mock order API demonstrates both modes | Tests |
| M4-62 Test: crash after the external call but before the result is recorded leaves the attempt UNKNOWN_OUTCOME and nothing retried automatically | Fault-injection test (managed) |

### WP4.6 Managed unknown-outcome recovery (A1 #6)

First implementation is **terminate and reconcile**.

| Task | Detail | Acceptance |
| --- | --- | --- |
| M4-70 The ASL `Catch` for ambiguous failures invokes an **UNKNOWN_OUTCOME recorder** that persists the uncertain task (task instance ID, operation key, connector, evidence so far), then the state machine stops with a distinct error | Execution ends with status mapped to RECONCILIATION_REQUIRED in the projection |
| M4-71 Reconcile API `POST /v1/executions/:id/tasks/:taskId/reconcile` (tRPC `execution.reconcileTask`): operator/admin/owner only; input: decision (`succeeded`, `failed`, `did-not-happen`), evidence note (required), optional recorded output; writes audit record; never calls the connector | Role tests; audit written |
| M4-72 **Recovery execution**: a new execution of the **same pinned version** linked with `recoveryOf`; settled non-idempotent tasks are supplied as **pre-resolved results** so they are not repeated. Mechanism: the compiler emits, ahead of each non-idempotent task, a Choice on `preResolved[taskInstanceId]` that routes to a Pass with the recorded output; completed tasks of the original run are supplied the same way | Test: recovery run does not repeat a settled non-idempotent task; links to the original |
| M4-73 Studio: unknown-outcome review panel on the run page (basic; the full explorer comes in M5), button "start recovery run" | e2e |
| M4-74 Capability matrix entry documented: managed mode terminates and recovers through a new run; native may suspend and resume (M6); parity tests do not require identical recovery (§13, A1 #6) | Doc |

### WP4.7 Approvals (EX-06)

| Task | Detail | Acceptance |
| --- | --- | --- |
| M4-80 ASL generation for the Approval node: callback Task with `.waitForTaskToken` invoking an **approval-request Lambda**; task token stored **encrypted server-side**, never exposed to the browser; approval record `APPROVAL#id` with status, deadline, allowed roles | ASL golden + token-exposure test |
| M4-81 Approval decision: tRPC `approval.decide` and a plain HTTP decision link `/v1/approvals/:id/decision` (signed, single-use); verifies role, approval status and deadline in a transaction, then calls `SendTaskSuccess`; a **rejection is a normal output**, not a failure | Tests incl. double-decision and expired approval |
| M4-82 Deadline: approval timeout maps to `APPROVAL_EXPIRED` | Test with a short deadline |
| M4-83 Approval inbox UI (pending list by role, decide with comment, history) polling in M4 | e2e |
| M4-84 **Long wait test**: approval created, run waits across a long period (the test uses a shortened but non-trivial wait plus a recorded 24-hour manual run), Lambda never sleeps; decision resumes correctly | Recorded evidence |
| M4-85 Wait/delay node UI and duration expression support | e2e |

### WP4.8 Scheduled triggers (MG-07)

| Task | Detail | Acceptance |
| --- | --- | --- |
| M4-90 Schedule trigger: cron or rate expression, timezone, enabled flag; creates an **EventBridge Scheduler** schedule with a deterministic name; stores schedule ID in `TRIGGER#id`; role for Scheduler limited to the router queue | Create/update/delete tests; idempotent creation |
| M4-91 Scheduled start uses an idempotency key derived from schedule ID + scheduled time so a duplicate fire starts one run | Test |
| M4-92 Disable, archive and delete cascade to the schedule; the kill switch disables schedulers (§24) | Test |
| M4-93 UI: schedule panel with timezone picker and next-run preview | e2e |

### WP4.9 Draft test-node execution (§03)

| Task | Acceptance |
| --- | --- |
| M4-95 "Test node" in the inspector: runs **one** node with fixture inputs through the executor in a bounded sandbox path (separate API, strict timeout and size limits, rate limited), **requires explicit consent** for external writes (non-idempotent or idempotent writes show a confirmation) | Test: write connector refuses without consent flag |
| M4-96 Test output can be saved as the node's pinned sample for expression autocomplete (feeds ST-07) | Test |

### WP4.10 Managed reconciliation completion (must close in M4)

| Task | Detail | Acceptance |
| --- | --- | --- |
| M4-100 Scheduled reconciler against `DescribeExecution` and `GetExecutionHistory` for all non-terminal managed runs and for runs with missing notifications; preserve source event IDs; never overwrite a terminal state with a stale event | Test: dropped EventBridge event repaired |
| M4-101 Reconcile the uncertain-start case (execution name exists but record says REQUESTED) | Fault-injection test |
| M4-102 Verify the tenant counter returns to zero after a batch of mixed success, failure, cancel and unknown-outcome runs | Test |
| M4-103 Track billable transitions per execution (history event counts incl. retries) into the execution record for the cost model | Recorded for the fixtures |

## 6. Interfaces and contracts frozen

`ConnectorAction`, `ConnectorContext`, connector manifest v1, error classes and normalizer, credential item shape, credential API, approval record, unknown-outcome record, `recoveryOf` link and the `preResolved` input convention, schedule trigger item.

## 7. Security gates (§25 M4)

- Connector SDK has **no access to raw credentials**.
- SSRF guard and DNS-rebinding fixture land with the first outbound HTTP connector.
- Credential rotation, revocation and single-flight OAuth refresh.
- KMS decrypt only for the executor role, with encryption-context conditions.
- Workers check credential status at the start of every attempt.
- Approval tokens encrypted at rest and never returned to a browser.
- Log scan with canary secrets passes.

## 8. Tests and evidence

| Evidence | Where |
| --- | --- |
| SSRF suite including DNS rebinding | `packages/connector-sdk/test/ssrf` |
| Credential suite: encryption context, response scan, rotation grace, revocation, OAuth single-flight, log scan | `apps/api/test/credentials` |
| Connector contract suite run for every built-in connector | CI |
| Approval long-wait run (recorded) | `docs/evidence/m4-approval-wait.md` |
| Unknown-outcome managed test (no auto retry, recovery links to original, settled task not repeated) | Integration |
| Milestone note, effort log row | `docs/evidence/m4.md` |

## 9. ADRs

ADR-013 (side effects, final), a new ADR for credential envelope encryption (KMS key per environment, encryption context), a new ADR for managed unknown-outcome recovery (terminate and reconcile), ADR-015 follow-up.

## 10. Risks and cut options

| Risk | Mitigation |
| --- | --- |
| SSRF guard has subtle bypasses | Treat the suite as living; add every bypass found; re-run in M8 audit |
| OAuth provider dependency delays | Use a fake OAuth server for the suite; connect one real provider last |
| Pre-resolved recovery design leaks complexity into ASL | Prototype in the first days; fallback: recovery re-executes only tasks after the uncertain one when the plan is a straight sequence, documented limitation |
| Approval link security | Signed, single-use, role checked server side on decision |

Cut options: second OAuth connector (not required), S3 connector list action, scheduled trigger polish. **Never cut** the SSRF suite, credential lifecycle, or the retry matrix.

## 11. Deliverables checklist

- [ ] Final connector SDK, contract test kit, authoring guide
- [ ] Credential lifecycle with KMS envelope encryption and secret broker
- [ ] OAuth with single-flight refresh
- [ ] HTTP connector with SSRF guard and suite, S3 connector, one OAuth connector
- [ ] Retry matrix enforced, managed unknown-outcome recovery with `recoveryOf`
- [ ] Approvals with inbox and long-wait evidence
- [ ] Scheduled triggers
- [ ] Draft test-node execution
- [ ] Managed reconciliation complete
- [ ] Tag `m4`
