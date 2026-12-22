# Phase M0: Foundation

**Weeks:** 2 to 3 (cumulative 2 to 3) · **Spec:** §06, §08, §22 (preflight), §23, §24, §25 (M0 row and gates), Appendix "facts to re-verify" · **Back to:** [master plan](README.md)

## 1. Goal and exit criteria

Turn the Turborepo starter into the target monorepo, with CI, a deployable empty AWS stack, the skeletons of the Studio and the API, and the guardrails (layering lint, tenant-scoped repository, cost controls, preset isolation) that every later phase depends on.

**Exit (spec):** a fresh clone deploys an empty stack and passes CI.

Concretely:

- `git clone` then `pnpm install` then `pnpm preflight` then `pnpm cdk:deploy` creates the managed preset stack with no errors, and `GET /v1/health` returns 200 through API Gateway, authenticated and unauthenticated routes behaving correctly.
- `pnpm lint`, `pnpm check-types`, `pnpm test`, `pnpm build` pass in CI on a pull request, including CDK synth and a diff comment.
- The managed preset synthesizes zero native-runtime resources (A1 #8).

## 2. Scope in

Monorepo restructure, tooling, package skeletons, Studio and API skeletons, the layering architecture and its lint enforcement, CDK stacks for every concern (mostly empty), CI/CD, the preflight script, cost guardrails, observability helpers, policy profile types, ADR scaffolding, and the fact re-verification.

## 3. Scope out

Any workflow logic, compiler, Cognito user flows, real connectors, WebSocket API, Step Functions state machines, native queues and orchestrator. Those stacks exist as empty or stub constructs only.

## 4. Entry criteria

- An AWS account (sandbox) with admin access for bootstrap, MFA, and a region chosen (default `ap-southeast-1`).
- Node >= 24 installed. Docker installed (local emulators).
- Decision D-1 (pnpm) accepted.

## 5. Work packages

### WP0.1 Verify facts and record decisions (day 1 to 2)

| Task                                                                                                                                                                                                                                                                       | Acceptance                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| M0-01 Read the installed turbo docs (`node -p "require.resolve('turbo/package.json')"`, then `docs/README.md` and the pages on tasks, workspaces, CI) as required by `AGENTS.md`                                                                                           | Notes in verification log; any deprecated key in current `turbo.json` fixed                                   |
| M0-02 Re-verify every item in master plan section 9 against current AWS docs and price pages                                                                                                                                                                               | `docs/evidence/m0-verification-log.md` has value, date, link for each; any changed limit triggers a spec note |
| M0-03 TypeScript 7 / Next 16 / Node 24 toolchain check: Vitest, fast-check, tsx or esbuild, AWS CDK, tRPC, Zod, XYFlow, Monaco load                                                                                                                                        | A throwaway spike in `scratch/` (not committed) type-checks and runs; results in the log; pin or ADR if not   |
| M0-04 Move `DOC.md` to `docs/specification.md` (fix the "v1.1" title), keep a stub pointer at `DOC.md`                                                                                                                                                                     | Links in plan still resolve                                                                                   |
| M0-05 Create ADR scaffolding: `docs/adr/0000-template.md` (context, alternatives, decision, rationale, consequences) and ADR-001 to ADR-021 transcribed from §26, plus new ADR-022 (expression grammar), ADR-023 (Studio state), ADR-024 (pnpm), ADR-025 (local emulation) | 25 files, each with all five sections (§26 rule)                                                              |
| M0-06 Create `docs/evidence/`, `docs/runbooks/` (empty index), effort log `docs/evidence/effort-log.md`                                                                                                                                                                    | Effort log has a table header and an M0 row                                                                   |

### WP0.2 Monorepo restructure

| Task                                                         | Detail                                                                                                                                                                                                                                                                                               | Acceptance                                                                   |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| M0-10 Migrate to pnpm                                        | Delete `package-lock.json`; add `pnpm-workspace.yaml` (`apps/*`, `packages/*`, `infra/*`); set `packageManager` in root `package.json`; update `.npmrc`; update `devEngines`; update `.gitignore`                                                                                                    | `pnpm install --frozen-lockfile` works from clean clone; lockfile committed  |
| M0-11 Rename `apps/web` to `apps/studio`; delete `apps/docs` | Update workspace names, scripts, turbo filters, README                                                                                                                                                                                                                                               | `pnpm dev` starts Studio on :3000                                            |
| M0-12 Create `apps/api`                                      | TypeScript package, `src/handlers`, `src/trpc`, `src/services`, `src/repositories`                                                                                                                                                                                                                   | Builds with `tsc`                                                            |
| M0-13 Create 12 domain packages                              | `graph-model, ir, expressions, compiler, reducer, connector-sdk, backend-managed, backend-native, events, policy, observability, testkit`; each with `package.json` (exports map, `type: module`), `tsconfig` extending shared config, `src/index.ts`, Vitest config, README stating its purity rule | `pnpm build` and `pnpm test` run across all, even if each has one smoke test |
| M0-14 Create `infra/cdk`, `scripts/`                         | CDK app skeleton; scripts folder with entrypoints (`preflight`, `deploy`, `seed`, `cleanup`, `chaos`, `bench`) that print "not implemented" except `preflight`                                                                                                                                       | Commands exist and exit non-zero with a clear message when unimplemented     |
| M0-15 Update `turbo.json`                                    | Tasks: `build`, `lint`, `check-types`, `test`, `test:int` (no cache, needs emulators), `e2e` (no cache), `dev` (persistent), `cdk:synth`; correct `inputs`/`outputs` per package; remote cache off for now                                                                                           | `turbo run build` caches second run                                          |
| M0-16 Root scripts matching §23                              | `pnpm dev`, `test`, `test:int`, `e2e`, `cdk:diff`, `chaos <name>`, `bench <workload>`                                                                                                                                                                                                                | Each is defined (some placeholders)                                          |

### WP0.3 Quality tooling

| Task                                                                                                                                                                                   | Acceptance                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| M0-20 Shared ESLint config extended for pure packages: `no-restricted-imports` for `@aws-sdk/*`, `node:*` in pure packages (graph-model, ir, expressions, compiler, reducer)           | A deliberate violation fails lint (tested by a fixture)                                                                                      |
| M0-21 Layering lint (A2, §08): handlers may import services and AWS SDK; services must not import `@aws-sdk/*`, `aws-lambda`, `@trpc/server`; repositories implement domain interfaces | Boundary rules configured with `eslint-plugin-boundaries` or equivalent; CI check script `scripts/check-imports.ts` also greps built bundles |
| M0-22 Prettier, EditorConfig, commit conventions                                                                                                                                       | `pnpm format` idempotent                                                                                                                     |
| M0-23 Vitest workspace, coverage config, fast-check installed, coverage gate only on pure packages (start at 0, ratchet up each phase)                                                 | `pnpm test --coverage` prints per-package coverage                                                                                           |
| M0-24 Playwright installed in `apps/studio` with one smoke test against the dev server                                                                                                 | `pnpm e2e` passes locally                                                                                                                    |

### WP0.4 Architecture skeleton (layering and tenancy)

| Task                                                                                                                                                                                                                                                                                      | Acceptance                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| M0-30 Domain interfaces (in `apps/api/src/domain` or a small `packages/domain` if shared with workers; prefer inside the owning package): `ExecutionRepository { findById, commitTransition }`, `TaskDispatcher { dispatch }`, `DurableTimer { schedule }` with in-memory implementations | Unit tests against in-memory implementations                                            |
| M0-31 **Tenant-scoped repository** base: every repository method takes an `OrgScope` (organizationId) and builds keys through a single key-builder (`ORG#id...`); there is no method that reads without a scope. Contract-test suite parameterized over implementations                   | Test: calling with org A scope never returns org B items (in-memory and DynamoDB Local) |
| M0-32 Key builders for the five tables (§15) with unit tests, including zero-padded event sequence                                                                                                                                                                                        | Golden key tests                                                                        |
| M0-33 Error model: structured error bodies, error codes registry, correlation ID type                                                                                                                                                                                                     | Contract test on error shape                                                            |
| M0-34 `policy` package: `PolicyProfile` types (benchmark, demo), loader from config, default values per §24, `killSwitch` flag reader interface (no AWS yet)                                                                                                                              | Unit tests; profile selection recorded in config                                        |
| M0-35 `observability` package: JSON logger with redaction (denylist keys: authorization, token, secret, password, credential values), correlation ID and `traceparent` helpers, metric helper interface (no tenant or execution IDs as dimensions)                                        | Redaction unit tests incl. nested objects; log-scan test utility                        |

### WP0.5 Studio skeleton (`apps/studio`)

| Task                                                                                                                                                                                                                                                                               | Acceptance                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| M0-40 Tailwind + shadcn/Radix baseline in `packages/ui` (button, input, dialog, dropdown, tooltip, tabs, toast), theme tokens, dark mode                                                                                                                                           | Storybook-free: a `/dev/components` route renders every primitive |
| M0-41 App shell and routes: `/` (landing/sign-in placeholder), `/orgs/[orgId]` layout, `/orgs/[orgId]/workflows`, `/orgs/[orgId]/workflows/[id]` (editor placeholder), `/orgs/[orgId]/executions`, `/orgs/[orgId]/connectors`, `/orgs/[orgId]/approvals`, `/orgs/[orgId]/settings` | Navigation works; placeholders render                             |
| M0-42 tRPC client + TanStack Query provider wired to the API URL from env; type-safe `health.ping` call                                                                                                                                                                            | Studio shows server version from API                              |
| M0-43 Env handling with a validated schema (Zod) and a generated `.env.local` from CDK outputs (script in M9, manual in M0)                                                                                                                                                        | App fails fast on missing env                                     |

### WP0.6 API skeleton (`apps/api`)

| Task                                                                                                                                                                        | Acceptance                                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| M0-50 tRPC v11 router with `health.ping`, context factory (correlation ID, auth stub), middleware chain (logging, auth, org membership stubs)                               | Unit test using `createCaller`                                                                                     |
| M0-51 Lambda adapter handler for the control API and a plain HTTP handler skeleton for `/v1/webhooks/:publicId`, `/v1/approvals/:id/decision`, OAuth callbacks (return 501) | Invoked locally with sample API Gateway events                                                                     |
| M0-52 Local server (`pnpm dev` starts it) that mounts the same router and handlers using in-memory adapters                                                                 | Studio talks to it                                                                                                 |
| M0-53 Bundling with esbuild (minified, tree-shaken, ESM or CJS decision), per-handler entrypoints, bundle size report                                                       | Report in CI; control API bundle size recorded as baseline for the A2 cold-start budget (p95 cold start about 1 s) |

### WP0.7 Infrastructure (`infra/cdk`)

Stacks, one per concern (§23). All construct IDs and logical names stable.

| Stack             | Contents in M0                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data`            | Five DynamoDB tables (ControlPlane, Executions, Credentials, Delivery, Realtime) on-demand, PITR on, `schemaVersion` convention, key schemas per §15 (GSIs added additively in later phases), streams enabled on Executions and Delivery; S3 artifact bucket (private, versioned, block public access, SSE-KMS, lifecycle rules: sandbox retention 7 days for execution artifacts, none for definitions); one customer-managed KMS key per environment with rotation; migrations table |
| `auth`            | Cognito user pool and app client (no hosted UI users yet), password policy, MFA optional                                                                                                                                                                                                                                                                                                                                                                                               |
| `api`             | HTTP API with JWT authorizer (Cognito), `/v1/health` (unauthenticated) and `/trpc/*` (authenticated), throttling, access logs; webhook routes (unauthenticated, throttled) pointing to a stub; CORS for Studio origin                                                                                                                                                                                                                                                                  |
| `compute`         | Control API Lambda and trigger-gateway Lambda (stubs), **one IAM role per function** with least privilege; no VPC; log groups with short retention (7 days default)                                                                                                                                                                                                                                                                                                                    |
| `messaging`       | Empty in M0 except: `execution-requests` Standard queue + DLQ (needed from M2), EventBridge domain bus                                                                                                                                                                                                                                                                                                                                                                                 |
| `observability`   | CloudWatch dashboard shell, alarms for API 5xx and Lambda errors, SNS topic for alarms                                                                                                                                                                                                                                                                                                                                                                                                 |
| `managed-runtime` | Empty construct with the preapproved Step Functions execution role stub                                                                                                                                                                                                                                                                                                                                                                                                                |
| `native-runtime`  | **Only instantiated when preset is `experimental`**; empty stack in M0                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `cost`            | AWS Budget with 25/50/80 percent alerts (optional construct; or checked by preflight if the budget is created by hand), `platform:stack` tag aspect applied app-wide, kill-switch SSM parameter or DynamoDB flag item                                                                                                                                                                                                                                                                  |

| Task                                                                                                                                                                         | Acceptance                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| M0-60 Implement stacks above with `preset` context (`managed` default, `experimental`)                                                                                       | `cdk synth -c preset=managed` has no resource from the native stack |
| M0-61 **Preset isolation test** (A1 #8): a Vitest test synthesizes the managed preset and asserts no native queue, orchestrator, recovery schedule or benchmark stack exists | Test in CI; becomes a permanent regression guard                    |
| M0-62 `useReservedConcurrency` context flag read from preflight output (default false)                                                                                       | Stack deploys without reserved concurrency                          |
| M0-63 Removal policies: stateful resources `RETAIN` in production-like stacks, `DESTROY` in demo stack, reviewed explicitly in the CDK diff                                  | Checklist in PR template                                            |
| M0-64 Tagging aspect (`platform:stack`, `platform:preset`, `platform:env`)                                                                                                   | Test asserts every taggable resource has them                       |
| M0-65 CDK nag or equivalent static IAM review (cdk-nag) with suppressions documented                                                                                         | CI fails on new high findings                                       |

### WP0.8 Scripts

| Task                                                                                                                                                                                                                                                                                                                                                                                                                | Acceptance                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| M0-70 `scripts/preflight` (§22): checks credentials/profile and account ID, region supports Step Functions, Scheduler, WebSocket API, Cognito, CDK bootstrap present, Lambda concurrent-execution quota (via Service Quotas) with the threshold that sets `useReservedConcurrency`, AWS Budget exists with 25/50/80 alerts, billing alarm present; prints a pass/warn/fail table and writes `preflight-output.json` | Run against the sandbox account; fails clearly with a missing budget |
| M0-71 `scripts/deploy` skeleton: runs `cdk diff`, requires typed confirmation, deploys, prints outputs                                                                                                                                                                                                                                                                                                              | Works for the empty stack                                            |
| M0-72 `scripts/cleanup` skeleton: lists resources by `platform:stack` tag (Resource Groups Tagging API)                                                                                                                                                                                                                                                                                                             | Prints an inventory                                                  |

### WP0.9 CI/CD (§23)

| Task                                                                                                                                                                                                                                                                                                                                          | Acceptance                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| M0-80 PR workflow (GitHub Actions): pnpm install (frozen), lint, check-types, unit and property tests with coverage, `turbo run build --filter=...[origin/main]`, CDK synth for both presets, `cdk diff` posted as a PR comment, import-boundary check, dependency audit (non-blocking, high severity blocks release), secret scan (gitleaks) | Workflow green on a sample PR |
| M0-81 Main workflow: deploy to `dev` via **GitHub OIDC** with a least-privilege deploy role (no long-lived keys), then (empty) integration and e2e jobs                                                                                                                                                                                       | Deploy succeeds from CI       |
| M0-82 Bootstrap docs for the OIDC role and CDK bootstrap with a pinned qualifier                                                                                                                                                                                                                                                              | `docs/runbooks/bootstrap.md`  |
| M0-83 Dependabot or Renovate, lockfile committed, exact version pinning policy                                                                                                                                                                                                                                                                | Config in repo                |
| M0-84 PR template with the §25 milestone checklist and security gate checklist                                                                                                                                                                                                                                                                | Template present              |

### WP0.10 Local development mode (§23)

| Task                                                                                                                                                        | Acceptance                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| M0-90 `docker-compose.yml` with DynamoDB Local, ElasticMQ (SQS incl. FIFO), MinIO (S3); table creation script from the CDK table definitions to avoid drift | `pnpm test:int` can create tables and round-trip an item |
| M0-91 Seed scaffolding (`scripts/seed`) creating a demo org in the in-memory or local store                                                                 | Runs locally                                             |

## 6. Interfaces and contracts frozen at the end of M0

- Table key schema for all five tables (§15), additive changes only afterwards.
- Layering rule and lint config.
- Error body shape and correlation ID header names.
- Tenant-scoped repository contract.
- Preset names and what each includes.

## 7. Security gates (§25)

- Tenant-scoped repository interface from the first table access (M0-31).
- Per-function IAM roles in the first CDK stack (WP0.7).
- No secrets or payloads in logs (M0-35).
- Dependency scanning in CI (M0-80).
- Secret scanning in CI; no AWS keys in repo (OIDC only).

## 8. Tests and evidence

| Evidence                         | Where                                  |
| -------------------------------- | -------------------------------------- |
| CI green on PR and main          | CI badge                               |
| Preset isolation test            | `infra/cdk/test/preset.test.ts`        |
| Tenant scoping contract tests    | `apps/api` repositories                |
| Redaction tests                  | `packages/observability`               |
| Preflight output sample          | `docs/evidence/m0-preflight.txt`       |
| Fact verification log            | `docs/evidence/m0-verification-log.md` |
| Control API bundle size baseline | `docs/evidence/m0-bundle-size.md`      |
| Milestone note, effort log row   | `docs/evidence/m0.md`                  |

## 9. ADRs this phase

ADR-001 to ADR-021 transcribed; new ADR-022 (expression grammar, final decision lands in M1), ADR-023 (Studio state, final in M3), ADR-024 (pnpm), ADR-025 (local emulation strategy).

## 10. Risks and cut options

| Risk                                    | Mitigation                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| TypeScript 7 incompatibility with tools | M0-03 spike; pin tool-specific TS versions per package if needed                                       |
| Low Lambda quota on new account         | Preflight sets the flag; stack must work without it                                                    |
| Over-building infrastructure early      | M0 stacks are empty shells; add resources in the phase that needs them                                 |
| CI deploy role too broad                | Start with a documented minimal policy, tighten in M9 (clean-account deploy with least-privilege role) |

Cut option: skip cdk-nag and Renovate until M2.

## 11. Deliverables checklist

- [ ] pnpm monorepo with the layout in master plan section 6
- [ ] 12 domain package skeletons, `apps/studio`, `apps/api`, `infra/cdk`, `scripts/`
- [ ] Lint-enforced layering and purity rules
- [ ] Tenant-scoped repository + key builders
- [ ] CDK stacks, presets, tags, budget, KMS, five tables, bucket, Cognito, HTTP API
- [ ] Preflight script
- [ ] CI (PR and main) with OIDC deploy
- [ ] Local emulators and in-memory adapters
- [ ] ADRs 001 to 025, verification log, effort log
- [ ] Tag `m0`
