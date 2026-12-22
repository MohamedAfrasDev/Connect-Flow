import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Written by `pnpm preflight` at the repository root. */
export const PREFLIGHT_OUTPUT = join(import.meta.dirname, "..", "..", "..", "preflight-output.json");

export interface DeployTarget {
  readonly account: string | undefined;
  readonly region: string;
}

/**
 * Context defaults taken from the last preflight run. Explicit `-c` flags and
 * cdk.json still win. A result for another account or region is ignored.
 */
export function preflightContext(
  target: DeployTarget,
  path: string = PREFLIGHT_OUTPUT,
  warn: (message: string) => void = console.warn,
): { useReservedConcurrency?: boolean } {
  if (!existsSync(path)) return {};
  const out = JSON.parse(readFileSync(path, "utf8")) as {
    accountId?: string;
    region?: string;
    useReservedConcurrency?: unknown;
  };
  if (out.region !== target.region || (target.account !== undefined && out.accountId !== target.account)) {
    warn(`Ignoring ${path}: it was produced for another account or region. Run "pnpm preflight" again.`);
    return {};
  }
  return { useReservedConcurrency: out.useReservedConcurrency === true };
}
