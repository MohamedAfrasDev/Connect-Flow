import { describe, expect, it } from "vitest";
import { checkBundle, checkPackageJson, checkSource, importsOf } from "../src/boundaries.js";
import { runPreflight, type Probe } from "../src/preflight-checks.js";

const goodProbe = (over: Partial<Probe> = {}): Probe => ({
  identity: async () => ({ accountId: "123456789012", arn: "arn:aws:iam::123456789012:user/dev" }),
  cdkBootstrapVersion: async () => 30,
  lambdaConcurrencyQuota: async () => 1000,
  budgets: async () => [{ name: "b", thresholds: [25, 50, 80] }],
  billingAlarmCount: async () => 1,
  ...over,
});
const input = { region: "ap-southeast-1", supportedRegions: ["ap-southeast-1"], reservedConcurrencyThreshold: 1000 };

describe("preflight", () => {
  it("passes on a healthy account and enables reserved concurrency", async () => {
    const out = await runPreflight(goodProbe(), input);
    expect(out.ok).toBe(true);
    expect(out.output).toMatchObject({ accountId: "123456789012", useReservedConcurrency: true });
  });

  it("warns, and disables reserved concurrency, on a low Lambda quota (new accounts)", async () => {
    const out = await runPreflight(goodProbe({ lambdaConcurrencyQuota: async () => 10 }), input);
    expect(out.ok).toBe(true);
    expect(out.output.useReservedConcurrency).toBe(false);
    expect(out.results.find((r) => r.id === "lambda-quota")?.status).toBe("warn");
  });

  it("fails when no budget alerts at 25, 50 and 80 percent", async () => {
    const out = await runPreflight(goodProbe({ budgets: async () => [{ name: "b", thresholds: [80] }] }), input);
    expect(out.ok).toBe(false);
    expect(out.results.find((r) => r.id === "budget")?.status).toBe("fail");
  });

  it("fails when CDK is not bootstrapped and when credentials are missing", async () => {
    expect((await runPreflight(goodProbe({ cdkBootstrapVersion: async () => undefined }), input)).ok).toBe(false);
    const noCreds = await runPreflight(
      goodProbe({
        identity: async () => {
          throw new Error("no credentials");
        },
      }),
      input,
    );
    expect(noCreds.ok).toBe(false);
    expect(noCreds.results.find((r) => r.id === "budget")?.status).toBe("fail");
  });

  it("treats an unverified region as a warning", async () => {
    const out = await runPreflight(goodProbe(), { ...input, region: "af-south-1" });
    expect(out.results.find((r) => r.id === "region")?.status).toBe("warn");
  });
});

describe("boundary checker", () => {
  it("finds static, dynamic and re-export imports", () => {
    const src = `import a from "x"; export * from "y"; const z = await import("w"); const q = require("v");`;
    expect(importsOf(src).sort()).toEqual(["v", "w", "x", "y"]);
  });

  it("flags AWS and node imports in pure code but not relative or workspace imports", () => {
    const src = `import { S3Client } from "@aws-sdk/client-s3"; import fs from "node:fs"; import { a } from "./a.js"; import { b } from "@connectflow/ir";`;
    const v = checkSource("p.ts", src, "pure");
    expect(v.map((x) => x.message)).toEqual([
      'pure code must not import "@aws-sdk/client-s3"',
      'pure code must not import "node:fs"',
    ]);
  });

  it("flags HTTP and tRPC imports in services", () => {
    expect(checkSource("s.ts", `import { TRPCError } from "@trpc/server";`, "service")).toHaveLength(1);
    expect(checkSource("s.ts", `import { x } from "./helper.js";`, "service")).toHaveLength(0);
  });

  it("flags forbidden dependency declarations", () => {
    expect(
      checkPackageJson("package.json", JSON.stringify({ dependencies: { "@aws-sdk/client-s3": "1" } }), "pure"),
    ).toHaveLength(1);
    expect(checkPackageJson("package.json", JSON.stringify({ dependencies: { zod: "1" } }), "pure")).toHaveLength(0);
  });
});

describe("bundle checker", () => {
  const meta = (inputs: string[], external: string[] = []) =>
    JSON.stringify({
      inputs: Object.fromEntries(inputs.map((i) => [i, {}])),
      outputs: { "index.mjs": { imports: external.map((path) => ({ path, external: true })) } },
    });

  it("accepts handler code with the AWS SDK and Node built-ins left external", () => {
    expect(
      checkBundle("m", meta(["src/handlers/http.ts"], ["@aws-sdk/client-dynamodb", "module", "node:crypto"])),
    ).toEqual([]);
  });

  it("flags tooling, local mode, the native backend and unexpected externals", () => {
    const inputs = [
      "../../node_modules/.pnpm/aws-cdk-lib@2/node_modules/aws-cdk-lib/index.js",
      "src/local/server.ts",
      "../../packages/backend-native/src/index.ts",
    ];
    expect(checkBundle("m", meta(inputs, ["zod"]))).toHaveLength(4);
  });
});
