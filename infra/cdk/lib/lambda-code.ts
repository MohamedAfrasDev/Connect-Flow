import * as lambda from "aws-cdk-lib/aws-lambda";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { PlatformConfig } from "./config.js";

const API_DIST = join(import.meta.dirname, "..", "..", "..", "apps", "api", "dist");

/**
 * Code for a handler built by `pnpm --filter @connectflow/api build`.
 * With `stubAssets` (tests) an inline stub is used so synth needs no build.
 */
export function handlerCode(config: PlatformConfig, name: string): lambda.Code {
  if (config.stubAssets) {
    return lambda.Code.fromInline("export const handler = async () => ({ statusCode: 200 });");
  }
  const dir = join(API_DIST, name);
  if (!existsSync(dir)) {
    throw new Error(`Missing ${dir}. Run "pnpm --filter @connectflow/api build" first.`);
  }
  return lambda.Code.fromAsset(dir);
}
