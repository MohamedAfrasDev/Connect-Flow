import { config as baseConfig } from "./base.js";

/**
 * Restricted-import patterns for the pure packages (graph-model, ir, expressions,
 * compiler, reducer, policy, observability, persistence). They must run in a
 * browser Web Worker and in unit tests with no cloud or Node access.
 */
export const pureRestrictedImports = [
  "@aws-sdk/*",
  "@smithy/*",
  "aws-lambda",
  "aws-cdk-lib",
  "aws-cdk-lib/*",
  "node:*",
  "fs",
  "fs/*",
  "path",
  "crypto",
  "child_process",
  "http",
  "https",
  "net",
  "os",
  "buffer",
  "stream",
  "worker_threads",
];

/** @type {import("eslint").Linter.Config[]} */
export const pureConfig = [
  ...baseConfig,
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: pureRestrictedImports,
              message:
                "Pure packages must not import AWS SDKs or Node built-ins (see docs/plan/README.md section 6).",
            },
          ],
        },
      ],
    },
  },
];
