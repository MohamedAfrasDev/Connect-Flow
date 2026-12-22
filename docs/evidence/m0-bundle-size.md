# Control API bundle size baseline

Minified esbuild ESM bundles with `@aws-sdk/*` left to the Lambda runtime. Recorded 2026-12-20; the baseline for the A2 cold-start budget (p95 about 1 s).

| Handler     | Bytes  |
| ----------- | ------ |
| control-api | 54,620 |
| http        | 4,012  |

Cold-start time itself is not measured: nothing has been deployed.
