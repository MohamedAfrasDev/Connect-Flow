/**
 * Policy profiles (spec section 24). The numeric caps below are initial
 * values chosen for M0; the spec only says "low" or "small cap" for the demo
 * profile, so these are tuned in M8 against measurements.
 */
export type ProfileName = "benchmark" | "demo";

export interface PolicyProfile {
  readonly name: ProfileName;
  readonly whoCanRun: "owner-only" | "rate-limited-signups";
  readonly maxConcurrentExecutionsPerTenant: number;
  readonly maxDailyExecutionsPerTenant: number;
  readonly maxTasksPerExecution: number;
  /** Maximum items a map may iterate and branches a parallel may fan out to. */
  readonly maxMapItems: number;
  readonly maxParallelBranches: number;
  readonly maxMapConcurrency: number;
  readonly maxPayloadBytes: number;
  readonly maxRetryAttempts: number;
  readonly maxExecutionDurationMs: number;
  readonly outboundHttpsOnly: boolean;
  readonly outboundAllowlistOnly: boolean;
  readonly artifactRetentionDays: number;
  readonly spendAlarmUsd: number;
  readonly killSwitchArmed: true;
}

const DAY = 24 * 60 * 60 * 1000;

export const DEMO_PROFILE: PolicyProfile = Object.freeze({
  name: "demo",
  whoCanRun: "rate-limited-signups",
  maxConcurrentExecutionsPerTenant: 2,
  maxDailyExecutionsPerTenant: 50,
  maxTasksPerExecution: 25,
  maxMapItems: 10,
  maxParallelBranches: 4,
  maxMapConcurrency: 2,
  maxPayloadBytes: 64 * 1024,
  maxRetryAttempts: 3,
  maxExecutionDurationMs: DAY,
  outboundHttpsOnly: true,
  outboundAllowlistOnly: true,
  artifactRetentionDays: 7,
  spendAlarmUsd: 25,
  killSwitchArmed: true,
});

export const BENCHMARK_PROFILE: PolicyProfile = Object.freeze({
  name: "benchmark",
  whoCanRun: "owner-only",
  maxConcurrentExecutionsPerTenant: 50,
  maxDailyExecutionsPerTenant: 100_000,
  maxTasksPerExecution: 1_000,
  maxMapItems: 1_000,
  maxParallelBranches: 50,
  maxMapConcurrency: 50,
  maxPayloadBytes: 256 * 1024,
  maxRetryAttempts: 5,
  maxExecutionDurationMs: 7 * DAY,
  outboundHttpsOnly: false,
  outboundAllowlistOnly: true,
  artifactRetentionDays: 1,
  spendAlarmUsd: 10,
  killSwitchArmed: true,
});

const PROFILES: Record<ProfileName, PolicyProfile> = { demo: DEMO_PROFILE, benchmark: BENCHMARK_PROFILE };

export class UnknownProfileError extends Error {
  constructor(name: string) {
    super(`Unknown policy profile "${name}" (expected "demo" or "benchmark")`);
    this.name = "UnknownProfileError";
  }
}

/** The safe default is the restrictive demo profile; unknown names are an error, never a fallback. */
export function loadProfile(name: string | undefined): PolicyProfile {
  if (name === undefined || name === "") return DEMO_PROFILE;
  if (name !== "demo" && name !== "benchmark") throw new UnknownProfileError(name);
  return PROFILES[name];
}
