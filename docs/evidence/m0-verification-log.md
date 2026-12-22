# M0 fact verification log

Spec Appendix: "AWS limits change. Re-check these against current documentation at the start of M0."

**Status: NOT YET VERIFIED.** The values below are what `docs/specification.md` assumes. Each row needs a date, a source link and a result before the dependent milestone starts. Nothing here has been checked against live AWS documentation or price pages.

| Fact                                                           | Spec value                                  | Needed by                | Verified value | Date | Source |
| -------------------------------------------------------------- | ------------------------------------------- | ------------------------ | -------------- | ---- | ------ |
| DynamoDB transaction limits                                    | 100 distinct items, 4 MB                    | M2 (outbox), M6          |                |      |        |
| DynamoDB Streams retention                                     | 24 hours                                    | M2 (relay)               |                |      |        |
| EventBridge Scheduler precision                                | minute-level                                | M4, M6                   |                |      |        |
| API Gateway WebSocket limits                                   | 2 h connection, 10 min idle                 | M5                       |                |      |        |
| Step Functions Standard history limit                          | 25,000 events                               | M2 (capability check)    |                |      |        |
| Step Functions payload limit                                   | 256 KiB per state                           | M2                       |                |      |        |
| SQS visibility timeout and FIFO dedup window                   | dedup 5 minutes                             | M2, M6                   |                |      |        |
| New-account Lambda concurrency quota                           | low; reserved concurrency may be impossible | M0 (preflight threshold) |                |      |        |
| Prices: Step Functions transitions, DynamoDB, Lambda, SQS, KMS | $0.025 per 1,000 transitions                | M8                       |                |      |        |
| Region `ap-southeast-1` offers every service used              | assumed yes                                 | M0 (deploy)              |                |      |        |

## Toolchain compatibility (checked 2026-12-20, local machine)

| Item                                             | Result                                                                                                                                                                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node                                             | Installed v22.23.5. Root `engines` was `>=24`; relaxed to `>=22` because nothing needs 24 yet. CI pins Node 24.                                                                                               |
| pnpm                                             | 12.30.1 via Corepack; works.                                                                                                                                                                                  |
| TypeScript 7.0.2                                 | `tsc --noEmit` passes in all packages; Vitest 5.1.2 runs TS sources.                                                                                                                                          |
| typescript-eslint                                | Not adopted: ESLint keeps the Babel parser, because the TypeScript 7 native compiler's JS API compatibility with typescript-eslint was not confirmed. Unused locals are enforced by `tsc` (`noUnusedLocals`). |
| Next 16.3.8 build                                | Passes.                                                                                                                                                                                                       |
| aws-cdk-lib 2.279.0                              | `cdk synth` passes for both presets.                                                                                                                                                                          |
| tRPC 11.37.2, Zod 4.6.7, TanStack Query 5        | Pass in api and studio.                                                                                                                                                                                       |
| Turborepo 2.11.17 bundled docs (M0-01)           | Read `docs/README.md` and the CI page. No deprecated keys noticed in `turbo.json`.                                                                                                                            |
| cdk-nag 3.1.0                                    | Runs as a CDK validation plugin; unacknowledged findings fail synth.                                                                                                                                          |
| fast-check 5.0.1                                 | Passes; it has no default export.                                                                                                                                                                             |
| XYFlow 13.1.0, Monaco 0.58.0 (M0-03, 2026-12-22) | Throwaway spike outside the repo: type-checks with TypeScript 7 and React 19, bundles with esbuild and renders in Edge. Monaco needs its web workers wired up. Not yet tried inside a Next build (M3).        |
| Browser build of pure packages                   | Not yet checked (M1 adds a browser smoke test).                                                                                                                                                               |
