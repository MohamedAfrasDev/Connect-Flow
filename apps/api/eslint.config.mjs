import { config } from "@repo/eslint-config/base";
import globals from "globals";

/**
 * Layering rule (spec section 08, amendment A2):
 *   handlers  -> parse input, call services
 *   services  -> framework independent: no HTTP, tRPC, Lambda or AWS SDK imports
 */
const infrastructureImports = [
  "@aws-sdk/*",
  "@smithy/*",
  "aws-lambda",
  "@trpc/server",
  "@trpc/server/*",
  "node:http",
  "node:https",
  "http",
  "https",
  "../handlers/*",
  "../trpc/*",
  "../local/*",
];

export default [
  ...config,
  { languageOptions: { globals: { ...globals.node } } },
  {
    files: ["src/services/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: infrastructureImports,
              message:
                "Services are framework independent: no HTTP, tRPC, Lambda or AWS SDK imports (spec section 08, A2). Use a port interface and inject an adapter.",
            },
          ],
        },
      ],
    },
  },
  { ignores: ["dist/**"] },
];
