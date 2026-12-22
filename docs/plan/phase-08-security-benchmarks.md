# Phase M8: Security Audit and Benchmarks

**Weeks:** 3 to 4 (cumulative 33 to 43) · **Spec:** §19 (security), §21 (verification, benchmarks, hypotheses, trade-off table), §24 (policy profiles, credit guardrails), §22 (idle cost), §23 (restore drill), §25 (M8 row and gates), §26 · **Back to:** [master plan](README.md)

## 1. Goal and exit criteria

Two jobs: audit what was built (security is built per phase; this is the review, not the first implementation) and produce the evidence the portfolio claims depend on: measured benchmarks, cost per successful run from billing data, answers to the six engineering hypotheses, and a runtime selection guide that is honest about when Step Functions wins.

**Exit (spec):** raw results, hypotheses answered honestly, and a runtime selection guide.

## 2. Scope in

Full security audit with remediation, kill-switch test under load, policy profile enforcement tests, load and benchmark harness (k6, `pnpm bench`), eight benchmark workloads on both runtimes, cost measurement from billing export, frontend benchmarks, restore drill, idle cost measurement, runtime comparison UI, hypotheses report, runtime selection guide.

## 3. Scope out

Optimizations beyond what the audit and benchmarks require (an optimization motivated by a benchmark finding can be done, but record before/after). Stretch targets (1,000 nodes, 1,000 runs, 1,000 transitions per second) remain **unvalidated** unless actually measured. Never present them as achieved.

## 4. Entry criteria

- M7 exit; both runtimes deployed with the `experimental` preset in a dedicated benchmark environment.
- AWS Budget and kill switch armed with the lower benchmark threshold; spend recorded before starting.
- Policy profile switching works as a recorded configuration change (§24).

## 5. Work packages

### WP8.1 Security audit (§19, §25 M8)

Run as a structured review. Use the security-auditor agent type for an independent pass, then fix findings.

| Task                                                                                                                                                                                                                                                                          | Detail                          | Acceptance |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ---------- |
| M8-01 **Threat model document**: assets, actors, trust boundaries, and the §19 threat/control table with the test or evidence for each control                                                                                                                                | `docs/security/threat-model.md` |
| M8-02 **End-to-end cross-tenant pass**: every tRPC procedure, plain route, WebSocket subscription, artifact URL and approval link attacked from another tenant and from every lower role; includes guessed IDs and replayed signed URLs                                       | Suite green; findings log       |
| M8-03 **KMS flow review**: key policy, grants, encryption context enforcement, who can `Decrypt`, rotation, cross-environment key separation; confirm no custom crypto                                                                                                        | Review note                     |
| M8-04 **IAM review of every function**: generate the policy matrix from CDK, check against §19 "IAM boundaries" table, run the policy simulator for forbidden actions (PassRole to other roles, decrypt from the API role, worker writing execution META, wildcard resources) | Matrix + simulator results      |
| M8-05 **Dependency and supply-chain gate**: audit, lockfile integrity, pinned versions, high-severity findings block release in CI                                                                                                                                            | Gate enforced                   |
| M8-06 Re-run the SSRF suite (incl. DNS rebinding) and extend with newly known bypasses; run against the deployed demo stack                                                                                                                                                   | Pass                            |
| M8-07 Webhook and approval link attacks: forged signature, replay outside the time window, replay within window (dedupe), tampered body, oversize payload                                                                                                                     | Pass                            |
| M8-08 Expression abuse corpus: deep nesting, huge outputs, prototype keys, ReDoS-like patterns in string functions                                                                                                                                                            | Bounded, no hang                |
| M8-09 **Log and artifact secret scan** over all environments with canary secrets (M4-30 extended to both runtimes and chaos runs)                                                                                                                                             | Zero canaries leaked            |
| M8-10 Browser security: CSP, cookie flags, CORS, clickjacking, XSS in run output rendering (artifact inspector escapes everything), Monaco content handling                                                                                                                   | Checklist + tests               |
| M8-11 **Kill-switch test under load**: while a load test runs, flip the switch; admission rejects new runs, schedulers disabled, workers stop starting new attempts; in-flight runs settle; measure time to effect                                                            | Result in report                |
| M8-12 **Policy profile enforcement tests**: demo profile caps (concurrent runs per tenant, tasks per execution, fan-out/map size, payload size, allowlist HTTPS-only, retention 7 days) are enforced server-side; benchmark profile lifts them for the owner only             | Test per row of the §24 table   |
| M8-13 Clean-up of findings: every finding gets severity, fix or accepted-risk note with owner and ADR if architectural                                                                                                                                                        | `docs/security/findings.md`     |

### WP8.2 Benchmark harness

| Task                                                                                                                                                                                                                                                                                                                                                                | Detail                                             | Acceptance |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ---------- |
| M8-20 `pnpm bench <workload>` runner: deploys nothing itself; targets a given environment; records configuration, region, date, policy profile, versions, commit SHA with every result                                                                                                                                                                              | Metadata in each result file                       |
| M8-21 k6 scripts for admission, start latency, throughput and contention; custom collectors reading execution timing from the projection (not from client-side guesses)                                                                                                                                                                                             | Scripts committed                                  |
| M8-22 **Eight workloads** (§21): short sequential, wide parallel, nested conditional, bounded map, long-duration wait, retry-heavy, failure-recovery, multi-tenant contention (fixtures from M1/M7)                                                                                                                                                                 | Each runs on both runtimes with identical inputs   |
| M8-23 Measurements per workload (§21 categories): latency P50/P95/P99 (start and end to end), throughput (executions and transitions per second), reliability (completion, failure, recovery rates), recovery time per injected fault, persistence (read/write consumption, transaction conflicts), compute (Lambda duration and invocation counts), cost, frontend | Raw CSV/JSON exports in `docs/evidence/bench/raw/` |
| M8-24 **Benchmark profile targets** (§01): 100-node workflows, 50 concurrent active executions, 50 native transitions per second, 24-hour waits; record pass/miss honestly                                                                                                                                                                                          | Table                                              |
| M8-25 Bounded **campaigns**: each campaign has a spend limit; record spend before and after; tear down afterwards                                                                                                                                                                                                                                                   | Campaign log                                       |
| M8-26 Warm-up and repetition policy: discard cold starts separately and report them, at least 5 repetitions, report variance                                                                                                                                                                                                                                        | Method doc                                         |

### WP8.3 Cost measurement

| Task                                                                                                                                                                                                                                          | Detail                                                                                               | Acceptance |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------- |
| M8-30 **Cost model fields recorded per run** (§24): transitions or task attempts, Lambda duration and memory, DynamoDB read/write units, SQS requests, S3 requests and bytes, data transfer                                                   | Stored on the execution record or in a benchmark side table                                          |
| M8-31 **Billing-based cost**: cost allocation tags enabled, Cost and Usage Report or Cost Explorer export per `platform:stack` and per runtime stack; compute **measured cost per successful run** and per 1,000 executions for each workload | Table separating **estimated** per-execution cost from **aggregated AWS billing data** (never mixed) |
| M8-32 Reconcile estimated vs billed; explain gaps (billing delay, free tier, shared costs)                                                                                                                                                    | Section in report                                                                                    |
| M8-33 Step Functions: confirm transitions per run including the evaluator hop and retries; show the cost impact of the no-expression-lowering decision (ADR-007) and quantify the potential saving without implementing it                    | Table                                                                                                |
| M8-34 **Idle cost** of the experimental preset (sweeps, KMS key, storage, logs) measured over several days and documented (§22)                                                                                                               | `docs/evidence/m8-idle-cost.md`                                                                      |

### WP8.4 Frontend benchmarks (§07)

| Task                                                                                                                                                                                                                                                                                                                  | Acceptance     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| M8-40 Re-run the M3 harness on the final build: 100-node (design targets) and 500-node (stretch) frame time, validation P95, autocomplete P95, memory over 30 min, autosave recovery; reconnect + catch-up for a 1,000-event run; fill **Measured** columns, keep **Design target** and **Stretch** columns unchanged | Updated tables |
| M8-41 Explorer scale: 10,000-event timeline render and scroll                                                                                                                                                                                                                                                         | Result         |

### WP8.5 Reliability checks and restore drill

| Task                                                                                                                                                   | Acceptance                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| M8-50 **Point-in-time recovery restore drill** (§23): restore a DynamoDB table to a point in time into a new table, verify, document steps and timings | `docs/runbooks/restore-drill.md` + recorded evidence |
| M8-51 Re-run all chaos experiments on the final build                                                                                                  | All pass, new reports                                |
| M8-52 Hot-partition check: measure transaction conflicts on a wide parallel run; shard counters or state **only if the data shows a problem**          | Decision recorded                                    |

### WP8.6 Runtime comparison feature (EX-12)

| Task                                                                                                                                                                                                             | Detail | Acceptance |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------- |
| M8-60 Comparison view in Studio: pick a version, run it on both backends with the same input, show normalized output diff, timeline side by side, latency, transitions, attempts, estimated cost, recovery notes | e2e    |
| M8-61 "Compare runtimes" action in the run dialog (starts two linked executions with a shared `comparisonId`)                                                                                                    | Test   |
| M8-62 Capability matrix surface: the editor shows which backend each workflow can use and why (E-CAP)                                                                                                            | Test   |

### WP8.7 Hypotheses report and selection guide (§21)

| Task                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Detail                                                                               | Acceptance |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------- |
| M8-70 Answer each hypothesis with data, whichever way it points: (1) native may be cheaper for certain short workflows (billing data); (2) native may provide more granular control (capability comparison); (3) managed may need less operational effort (operational complexity evaluation, hours spent); (4) the shared IR gives meaningful portability (compiler and parity tests); (5) native recovers from defined worker failures (chaos); (6) different runtimes perform better under different workloads (latency/throughput) | Each has verdict: supported, partly supported, or not supported, with evidence links |
| M8-71 Fill the **total engineering trade-off table** (§21): latency, throughput, cost per 1,000 executions, recovery time, execution control, **implementation effort (hours from the effort log)**, operational burden, debugging capabilities, infrastructure complexity, correctness test requirements                                                                                                                                                                                                                              | Table                                                                                |
| M8-72 **Runtime selection guide**: decision tree stating when to use Step Functions and when the native runtime, including cases where Step Functions wins                                                                                                                                                                                                                                                                                                                                                                             | `docs/runtime-selection-guide.md`                                                    |
| M8-73 Update the alternative-platform comparison (Inngest, Temporal) after verifying current features and prices (the spec says verify before publishing); keep it labelled qualitative                                                                                                                                                                                                                                                                                                                                                | Dated sources                                                                        |
| M8-74 Benchmark report: methodology, raw data links, configuration, region, date, policy profile in every table; **three separate columns: design targets, measured results, stretch targets**; no untested scalability claim presented as achieved                                                                                                                                                                                                                                                                                    | `docs/evidence/bench/report.md`                                                      |

## 6. Interfaces and contracts frozen

Benchmark result schema, report templates, runtime selection guide, security findings format.

## 7. Security gates (§25 M8)

Full audit complete: end-to-end cross-tenant pass, KMS flow review, IAM review, dependency scan gate, kill-switch test under load, policy profile enforcement. All high-severity findings closed or explicitly accepted with an ADR.

## 8. Tests and evidence

| Evidence                                                  | Where                            |
| --------------------------------------------------------- | -------------------------------- |
| Threat model, audit findings and fixes                    | `docs/security/`                 |
| Raw benchmark data and report                             | `docs/evidence/bench/`           |
| Billing export summaries and the estimate vs billed table | `docs/evidence/bench/cost.md`    |
| Kill-switch-under-load result                             | `docs/evidence/m8-killswitch.md` |
| Restore drill record                                      | `docs/runbooks/restore-drill.md` |
| Hypotheses verdicts, trade-off table, selection guide     | `docs/`                          |

## 9. ADRs

ADR-020 (evidence-based runtime selection, final with the verdict), ADR-007 follow-up (evaluator hop cost), ADR-015 follow-up (isolation audit result).

## 10. Risks and cut options

| Risk                                       | Mitigation                                                                                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Credit exhaustion                          | Bounded campaigns with spend caps; benchmark profile alarms; tear down after each campaign; check the $150 credit coverage and expiry first (§24) |
| Billing data lags 24 to 48 hours           | Schedule campaigns early in the phase; keep a buffer week                                                                                         |
| Results unflattering to the native runtime | Publish anyway (spec: results accepted whether or not they favour the custom engine)                                                              |
| Noisy measurements                         | Repetitions, variance, discard warm-up, document                                                                                                  |

Cut options: reduce workloads from eight to the five named in the §21 method (short linear, wide parallel, map over a large list, long wait, failing connector), skip the 500-node frontend run, skip Inngest/Temporal comparison refresh. **Do not cut** the security audit, the cost measurement from billing data, or the hypotheses answers.

## 11. Deliverables checklist

- [ ] Threat model, audit report, all high findings resolved
- [ ] Kill-switch-under-load and policy-profile tests
- [ ] Benchmark harness and eight workload results on both runtimes
- [ ] Cost per successful run from billing data, idle cost
- [ ] Frontend measurements filled in
- [ ] Restore drill recorded
- [ ] Runtime comparison UI
- [ ] Hypotheses verdicts, trade-off table, runtime selection guide
- [ ] Tag `m8`
