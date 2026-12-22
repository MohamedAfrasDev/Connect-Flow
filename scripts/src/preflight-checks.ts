/**
 * Pure evaluation logic for `scripts/preflight` (spec section 22). The AWS
 * calls live in `preflight.ts` behind the `Probe` interface so this file is
 * unit-testable.
 */
export type Status = "pass" | "warn" | "fail";

export interface CheckResult {
  readonly id: string;
  readonly status: Status;
  readonly message: string;
}

export interface Probe {
  identity(): Promise<{ accountId: string; arn: string }>;
  cdkBootstrapVersion(region: string): Promise<number | undefined>;
  /** Applied (or default) account quota for Lambda concurrent executions. */
  lambdaConcurrencyQuota(region: string): Promise<number | undefined>;
  budgets(accountId: string): Promise<Array<{ name: string; thresholds: number[] }>>;
  /** Billing alarms live in us-east-1 on AWS/Billing EstimatedCharges. */
  billingAlarmCount(): Promise<number>;
}

export interface PreflightInput {
  readonly region: string;
  /** Regions known to offer every service the platform uses. Loaded from docs/evidence/m0-verification-log.md. */
  readonly supportedRegions: readonly string[];
  /** Quota at or above which reserved concurrency is safe. Lambda keeps 100 unreserved, so this is a floor. */
  readonly reservedConcurrencyThreshold: number;
}

export const REQUIRED_BUDGET_THRESHOLDS = [25, 50, 80] as const;
export const MIN_BOOTSTRAP_VERSION = 21;

export interface PreflightOutcome {
  readonly results: CheckResult[];
  readonly ok: boolean;
  /** Written to preflight-output.json and read by the CDK app context. */
  readonly output: {
    readonly accountId?: string;
    readonly region: string;
    readonly useReservedConcurrency: boolean;
    readonly lambdaConcurrencyQuota?: number;
  };
}

async function guarded(id: string, fn: () => Promise<CheckResult>): Promise<CheckResult> {
  try {
    return await fn();
  } catch (error) {
    return {
      id,
      status: "fail",
      message: `${id} check failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

export async function runPreflight(probe: Probe, input: PreflightInput): Promise<PreflightOutcome> {
  const results: CheckResult[] = [];
  let accountId: string | undefined;
  let quota: number | undefined;

  results.push(
    await guarded("credentials", async () => {
      const who = await probe.identity();
      accountId = who.accountId;
      return { id: "credentials", status: "pass", message: `Authenticated as ${who.arn}` };
    }),
  );

  results.push(
    input.supportedRegions.includes(input.region)
      ? { id: "region", status: "pass", message: `${input.region} offers every required service` }
      : {
          id: "region",
          status: "warn",
          message: `${input.region} is not in the verified region list; confirm Step Functions, Scheduler, API Gateway WebSocket and Cognito availability`,
        },
  );

  results.push(
    await guarded("cdk-bootstrap", async () => {
      const v = await probe.cdkBootstrapVersion(input.region);
      if (v === undefined)
        return {
          id: "cdk-bootstrap",
          status: "fail",
          message: `CDK is not bootstrapped in ${input.region}; run "cdk bootstrap"`,
        };
      if (v < MIN_BOOTSTRAP_VERSION)
        return {
          id: "cdk-bootstrap",
          status: "warn",
          message: `CDK bootstrap version ${v} is older than ${MIN_BOOTSTRAP_VERSION}; re-run "cdk bootstrap"`,
        };
      return { id: "cdk-bootstrap", status: "pass", message: `CDK bootstrap version ${v}` };
    }),
  );

  results.push(
    await guarded("lambda-quota", async () => {
      quota = await probe.lambdaConcurrencyQuota(input.region);
      if (quota === undefined)
        return {
          id: "lambda-quota",
          status: "warn",
          message: "Could not read the Lambda concurrency quota; assuming it is low (no reserved concurrency)",
        };
      return quota >= input.reservedConcurrencyThreshold
        ? {
            id: "lambda-quota",
            status: "pass",
            message: `Lambda concurrency quota ${quota}; reserved concurrency enabled`,
          }
        : {
            id: "lambda-quota",
            status: "warn",
            message: `Lambda concurrency quota ${quota} is below ${input.reservedConcurrencyThreshold}; deploying with useReservedConcurrency=false (lower isolation, see README)`,
          };
    }),
  );

  results.push(
    await guarded("budget", async () => {
      if (!accountId) return { id: "budget", status: "fail", message: "Skipped: no account ID" };
      const budgets = await probe.budgets(accountId);
      const covering = budgets.find((b) => REQUIRED_BUDGET_THRESHOLDS.every((t) => b.thresholds.includes(t)));
      return covering
        ? { id: "budget", status: "pass", message: `Budget "${covering.name}" alerts at 25, 50 and 80 percent` }
        : {
            id: "budget",
            status: "fail",
            message:
              "No AWS Budget with alerts at 25, 50 and 80 percent. Create one before the first deploy (budgets alert but never stop spend)",
          };
    }),
  );

  results.push(
    await guarded("billing-alarm", async () => {
      const n = await probe.billingAlarmCount();
      return n > 0
        ? { id: "billing-alarm", status: "pass", message: `${n} billing alarm(s) found in us-east-1` }
        : {
            id: "billing-alarm",
            status: "warn",
            message: "No billing alarm in us-east-1 (enable billing alerts and create an EstimatedCharges alarm)",
          };
    }),
  );

  const useReservedConcurrency = quota !== undefined && quota >= input.reservedConcurrencyThreshold;
  return {
    results,
    ok: results.every((r) => r.status !== "fail"),
    output: {
      ...(accountId !== undefined ? { accountId } : {}),
      region: input.region,
      useReservedConcurrency,
      ...(quota !== undefined ? { lambdaConcurrencyQuota: quota } : {}),
    },
  };
}

export function formatResults(results: readonly CheckResult[]): string {
  const icon: Record<Status, string> = { pass: "PASS", warn: "WARN", fail: "FAIL" };
  return results.map((r) => `${icon[r.status]}  ${r.id.padEnd(14)} ${r.message}`).join("\n");
}
