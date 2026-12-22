# Phase M9: Delivery

**Weeks:** 2 to 3 (cumulative 35 to 46) · **Spec:** §22 (BYOC), §23 (environments, CI/CD, migrations, rollback), §24 (cost), §26 (portfolio evidence, demo script), §25 (M9 row and gates) · **Back to:** [master plan](README.md)

## 1. Goal and exit criteria

Make the project reproducible and reviewable by someone else: a documented deploy and teardown into any AWS account, a public constrained demo, and a repository where every claim can be verified in minutes.

**Exit (spec):** fresh-account deploy and teardown recorded.

## 2. Scope in

Final BYOC scripts (`preflight`, `deploy`, `seed`, `cleanup`), the two CDK presets verified in a clean account, least-privilege deploy role, hosted demo configuration, README with architecture diagram and demo video, ADR completion, runbooks completion, evidence folder indexing, data migrations tooling, release process.

## 3. Scope out

Guided setup CLI (M10), multi-region, additional connectors, public REST/OpenAPI layer.

## 4. Entry criteria

M8 exit. All security findings closed. Benchmark and hypothesis documents exist (they are linked from the README).

## 5. Work packages

### WP9.1 BYOC scripts and verification (§22)

| Task                                                                                                                                                                                                                                                                                                                                  | Detail                                                      | Acceptance |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---------- |
| M9-01 **`scripts/preflight` final**: credentials/account/region, services available in region (Step Functions, Scheduler, WebSocket API, Cognito), CDK bootstrap, Lambda concurrency quota (sets `useReservedConcurrency`), Budget and billing alarm present, Node/pnpm versions, preset choice                                       | Output table and `preflight-output.json` consumed by deploy |
| M9-02 **`scripts/deploy` final**: runs preflight, `cdk diff`, **requires confirmation**, deploys the chosen preset, writes Studio env config from stack outputs, prints the Studio URL and a **seeded sandbox login**                                                                                                                 | Works for `managed` and `experimental`                      |
| M9-03 **`scripts/seed` final**: demo organization, sample workflows (the fixtures incl. approval, parallel, retry, failure), mock connectors, demo users per role                                                                                                                                                                     | Idempotent re-run                                           |
| M9-04 **`scripts/cleanup` final**: empty S3 buckets (incl. versions), delete schedules, purge residual SQS messages, delete log groups, destroy the stack, then **list every remaining resource carrying `platform:stack`** and known leftovers (CDK bootstrap, retained KMS key pending deletion, pending S3 deletions)              | Report written to `cleanup-report.md`                       |
| M9-05 **Removal policy handling**: retain-on-delete **off** for the demo stack, **on** for production-like stacks, shown explicitly in the diff                                                                                                                                                                                       | Test                                                        |
| M9-06 Deployment verification steps (§22 in order): prerequisites and permissions, account and region verification, quota checks, CDK deploy, generated environment config, seed data, **smoke tests**, runtime verification (one sample workflow on **each backend** when experimental), safe teardown, remaining-resource inventory | `scripts/smoke` + guide                                     |
| M9-07 **Preset verification** (A1 #8): managed preset deploys and runs end to end with zero native resources; experimental adds native stack; BYOC verification, cost report and demo run per preset                                                                                                                                  | Report for each                                             |
| M9-08 **Cost report script** `scripts/cost-report`: lists resources by tag with measured or estimated cost; **managed preset lists no native resources**                                                                                                                                                                              | Output sample                                               |
| M9-09 No zero-charge promise: documentation lists retained resources, shared CDK bootstrap resources and deletions still pending                                                                                                                                                                                                      | README section                                              |

### WP9.2 Deploy role and CI/CD hardening (§19, §23, §25 M9 gate)

| Task                                                                                                                                                                                                                                                               | Detail                                      | Acceptance |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- | ---------- |
| M9-10 **Least-privilege deploy role**: derive from the CDK app's actual needs (use CloudTrail/Access Analyzer policy generation from a real deploy), scope by resource prefix and tags, no `*` admin; GitHub OIDC trust limited to the repo and branch/environment | Policy file in `infra/iam/deploy-role.json` |
| M9-11 **Clean-account deploy** using that role (not admin) from scratch; record the run                                                                                                                                                                            | Recorded run                                |
| M9-12 Environments: `local`, `dev`, `demo`, `benchmark` with their policy profiles; promotion flow merge to main, deploy dev, integration + e2e, deploy demo only after pass                                                                                       | Pipeline diagram + run                      |
| M9-13 Branch protection, required checks, release tags, changelog                                                                                                                                                                                                  | Config documented                           |
| M9-14 CI badges, test pyramid summary, coverage report for pure packages published                                                                                                                                                                                 | README badges                               |
| M9-15 **Rollback**: application rollback = redeploy previous artifact; published workflow versions immutable so rollback never alters running executions; rehearse once                                                                                            | Runbook + evidence                          |

### WP9.3 Data migrations (§23)

| Task                                                                                                                                                                                                                             | Acceptance                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| M9-20 Migration framework: dedicated migration Lambda, `Migrations` table recording applied IDs, **idempotent** scripts, additive schema changes only, items carry `schemaVersion`, **never rewrite execution history in place** | Test with a sample migration run twice |
| M9-21 Document the policy and add a CI check that new item shapes declare `schemaVersion`                                                                                                                                        | Check present                          |

### WP9.4 Hosted demo (§22 deployment modes, §24 demo profile)

| Task                                                                                                                                                                                                                                                                                                                                                  | Detail                                          | Acceptance |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---------- |
| M9-30 Host Studio on Vercel or Amplify against the AWS demo stack; custom domain optional; env from stack outputs                                                                                                                                                                                                                                     | Live URL                                        |
| M9-31 **Demo policy profile** enforced: rate-limited sign-ups (Cognito + a signup throttle/CAPTCHA-free verification such as email + API Gateway throttling), low concurrency (about 2 per tenant), small caps on tasks, fan-out, payload, allowlist-only HTTPS-only outbound, **seven-day** artifact retention, lower spend alarm, kill switch armed | Profile tests from M8 pass in the deployed demo |
| M9-32 Demo guardrails: only restricted connectors (mock order API, JSON transform, allowlisted HTTP), no OAuth connectors for public sign-ups, no code execution                                                                                                                                                                                      | Test                                            |
| M9-33 Abuse and cost drill: simulated burst of sign-ups and runs; confirm quotas and the kill switch hold within the credit balance                                                                                                                                                                                                                   | Drill report                                    |
| M9-34 Idle-mode: sweeps and schedulers off when the demo is idle, documented one-line toggle                                                                                                                                                                                                                                                          | Verified                                        |

### WP9.5 Documentation and portfolio evidence (§26)

| Task                                                                                                                                                                                                                                                                               | Acceptance                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| M9-40 **README**: what it is, positioning statement, architecture diagram (six planes, one execution owner), the two presets, quick start (local), BYOC deploy/destroy steps, a **two-minute demo video**, links to the specification, benchmark report, chaos log, ADRs, runbooks | README reviewed by a cold read-through (someone unfamiliar can run local mode in 15 minutes) |
| M9-41 Architecture diagrams (SVG/Mermaid in repo): logical six planes, native command processing, deployment protocol, request flow, state machines                                                                                                                                | Files in `docs/diagrams`                                                                     |
| M9-42 **ADR completion**: ADRs 001 to 025+ each with context, alternatives, decision, rationale and consequences; ADR-004 marked superseded where applicable; index page                                                                                                           | Index complete                                                                               |
| M9-43 Runbooks finalized and cross-linked from alarms: stuck executions, aged outbox, DLQ depth, throttling, tenant capacity drift, secret rotation, unwanted spend (kill switch), unknown-outcome reconciliation, rollback, restore drill, bootstrap                              | Each tested once                                                                             |
| M9-44 **Evidence index** `docs/evidence/README.md`: milestone notes, test reports, chaos logs, benchmark exports, coverage report, verification log, effort log; each README claim links to evidence                                                                               | Link checker passes                                                                          |
| M9-45 **Hardest-bugs write-up**: for example a join-count race, a stale timer, the lost-response publication, the capacity drift sweep race, and how reducer tests/chaos caught them                                                                                               | `docs/hardest-bugs.md`                                                                       |
| M9-46 Spec housekeeping: update `docs/specification.md` "Measured" columns with real values, mark facts re-verified, add a "what changed during implementation" appendix                                                                                                           | Commit                                                                                       |
| M9-47 BYOC guide `docs/byoc.md` covering prerequisites, preflight, the Lambda quota note and its lower-isolation guarantee, budgets, deploy, seed, smoke, teardown, residual inventory                                                                                             | Followed by a clean run                                                                      |

### WP9.6 Demo script and recording (§26)

Record following the spec script exactly:

1. Author a workflow with a parallel branch, a retry and an approval.
2. Publish and run on the native backend and watch the live graph.
3. Kill a worker mid-run and show lease recovery.
4. Replay a duplicate webhook.
5. Run the same workflow on Step Functions and compare the normalized timeline and cost.
6. Show an UNKNOWN_OUTCOME and reconcile it as an operator.
7. Tear everything down with the cleanup report.

| Task                                                                                                                                                                                                            | Acceptance                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| M9-50 Rehearse the script end to end on a fresh deploy; fix rough edges                                                                                                                                         | Dry run passes                   |
| M9-51 Record the **full demo** (fresh deploy through teardown) plus the **two-minute** cut for the README                                                                                                       | Videos published (unlisted link) |
| M9-52 Final tag `m9` / `v1.0.0`, release notes with known limitations (explicit list: single region, no heartbeats, tasks over 15 minutes unsupported natively, no untrusted code, stretch targets unvalidated) | Release published                |

## 6. Interfaces and contracts frozen

The v1.0 public surface: scripts and their flags, preset names, policy profile names, environment variable names, ADR index.

## 7. Security gates (§25 M9)

- **Clean-account deploy with the least-privilege deploy role.**
- Teardown inventory shows what remains.
- OIDC only, no long-lived keys; temporary credentials for CLI.
- Demo profile verified in the deployed demo.

## 8. Tests and evidence

| Evidence                                                                               | Where                               |
| -------------------------------------------------------------------------------------- | ----------------------------------- |
| Recorded fresh-account deploy, run on each backend, teardown and cleanup report (exit) | `docs/evidence/m9-fresh-deploy/`    |
| Preset reports (managed has zero native resources)                                     | `docs/evidence/m9-presets.md`       |
| Abuse and cost drill                                                                   | `docs/evidence/m9-demo-drill.md`    |
| Cold-read README test notes                                                            | `docs/evidence/m9-readme-review.md` |

## 9. ADRs

ADR-011 (reduced BYOC) final, ADR-001 and ADR-018 closing notes, new ADR for hosting the Studio (Vercel vs Amplify) and for the migration policy.

## 10. Risks and cut options

| Risk                                            | Mitigation                                                                                                         |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Least-privilege role breaks deploys iteratively | Generate from CloudTrail of a real admin deploy, then iterate in a throwaway account                               |
| Public demo cost abuse                          | Policy profile, kill switch, low alarm threshold, sign-up throttling, consider invite-only demo if the drill fails |
| Documentation sprawl                            | Single evidence index, link checker in CI                                                                          |

Cut options: hosted demo (keep local + BYOC + video), custom domain, second video cut. **Do not cut** the clean-account deploy and teardown recording.

## 11. Deliverables checklist

- [ ] Final preflight, deploy, seed, cleanup, smoke, cost-report scripts
- [ ] Both presets verified in a clean account with the least-privilege role
- [ ] Hosted demo with the demo profile and the abuse drill
- [ ] Migration framework and policy
- [ ] README, diagrams, ADR index, runbooks, evidence index, hardest-bugs write-up
- [ ] Demo video and two-minute cut
- [ ] Release `v1.0.0` (tag `m9`)
