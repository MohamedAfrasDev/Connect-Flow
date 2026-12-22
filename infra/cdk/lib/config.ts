import type { Construct } from "constructs";

export type Preset = "managed" | "experimental";
export type EnvName = "dev" | "demo" | "benchmark" | "prod";

export interface PlatformConfig {
  readonly preset: Preset;
  readonly envName: EnvName;
  /** Set by `scripts/preflight` from the account's Lambda concurrency quota (spec section 22). */
  readonly useReservedConcurrency: boolean;
  /** Development auth stub (M2 to M3 only). Never allowed outside local and dev. */
  readonly devAuth: boolean;
  readonly budgetEmail: string | undefined;
  /** Tests only: replace Lambda asset bundles with inline stubs so synth needs no build. */
  readonly stubAssets: boolean;
  readonly policyProfile: "demo" | "benchmark";
}

const PRESETS: readonly Preset[] = ["managed", "experimental"];
const ENVS: readonly EnvName[] = ["dev", "demo", "benchmark", "prod"];

function asBool(v: unknown, fallback: boolean): boolean {
  if (v === undefined || v === null || v === "") return fallback;
  return v === true || v === "true";
}

export function readConfig(node: Construct): PlatformConfig {
  const get = (k: string): unknown => node.node.tryGetContext(k);
  const preset = (get("preset") ?? "managed") as Preset;
  const envName = (get("envName") ?? "dev") as EnvName;
  if (!PRESETS.includes(preset)) throw new Error(`context preset must be one of ${PRESETS.join(", ")}`);
  if (!ENVS.includes(envName)) throw new Error(`context envName must be one of ${ENVS.join(", ")}`);

  const devAuth = asBool(get("devAuth"), false);
  if (devAuth && envName !== "dev") {
    throw new Error(
      "devAuth may only be enabled for envName=dev (the dev auth stub must never reach demo or production)",
    );
  }
  const budgetEmail =
    typeof get("budgetEmail") === "string" && get("budgetEmail") !== "" ? (get("budgetEmail") as string) : undefined;

  return {
    preset,
    envName,
    useReservedConcurrency: asBool(get("useReservedConcurrency"), false),
    devAuth,
    budgetEmail,
    stubAssets: asBool(get("stubAssets"), false),
    policyProfile: envName === "benchmark" ? "benchmark" : "demo",
  };
}

/** Demo stacks are disposable; everything else retains stateful resources (reviewed in the cdk diff). */
export const isDisposable = (c: PlatformConfig): boolean => c.envName === "demo" || c.envName === "dev";
