// Usage: pnpm preflight  (reads AWS credentials from the environment or profile; read-only calls only)
import { BudgetsClient, DescribeBudgetsCommand, DescribeNotificationsForBudgetCommand } from "@aws-sdk/client-budgets";
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import { CloudWatchClient, DescribeAlarmsCommand } from "@aws-sdk/client-cloudwatch";
import {
  GetAWSDefaultServiceQuotaCommand,
  GetServiceQuotaCommand,
  ServiceQuotasClient,
} from "@aws-sdk/client-service-quotas";
import { GetCallerIdentityCommand, STSClient } from "@aws-sdk/client-sts";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { TOOLKIT_STACK_NAME } from "../infra/cdk/lib/bootstrap.js";
import { formatResults, runPreflight, type Probe } from "./src/preflight-checks.js";

const region = process.env["AWS_REGION"] ?? process.env["CDK_DEFAULT_REGION"] ?? "ap-southeast-1";

// Regions to treat as verified; the list is confirmed during the M0 fact check (docs/evidence/m0-verification-log.md).
const supportedRegions = ["ap-southeast-1", "us-east-1", "us-west-2", "eu-west-1"];

const probe: Probe = {
  async identity() {
    const r = await new STSClient({ region }).send(new GetCallerIdentityCommand({}));
    return { accountId: r.Account ?? "", arn: r.Arn ?? "unknown" };
  },
  async cdkBootstrapVersion(r) {
    try {
      const out = await new CloudFormationClient({ region: r }).send(
        new DescribeStacksCommand({ StackName: TOOLKIT_STACK_NAME }),
      );
      const v = out.Stacks?.[0]?.Outputs?.find((o) => o.OutputKey === "BootstrapVersion")?.OutputValue;
      return v ? Number(v) : 0;
    } catch {
      return undefined;
    }
  },
  async lambdaConcurrencyQuota(r) {
    const client = new ServiceQuotasClient({ region: r });
    const input = { ServiceCode: "lambda", QuotaCode: "L-B99A9384" }; // Concurrent executions
    try {
      return (await client.send(new GetServiceQuotaCommand(input))).Quota?.Value;
    } catch {
      return (await client.send(new GetAWSDefaultServiceQuotaCommand(input))).Quota?.Value;
    }
  },
  async budgets(accountId) {
    const client = new BudgetsClient({ region: "us-east-1" });
    const list = await client.send(new DescribeBudgetsCommand({ AccountId: accountId }));
    const out: Array<{ name: string; thresholds: number[] }> = [];
    for (const b of list.Budgets ?? []) {
      if (!b.BudgetName) continue;
      const n = await client.send(
        new DescribeNotificationsForBudgetCommand({ AccountId: accountId, BudgetName: b.BudgetName }),
      );
      out.push({ name: b.BudgetName, thresholds: (n.Notifications ?? []).map((x) => x.Threshold ?? 0) });
    }
    return out;
  },
  async billingAlarmCount() {
    const r = await new CloudWatchClient({ region: "us-east-1" }).send(
      new DescribeAlarmsCommand({ AlarmTypes: ["MetricAlarm"], MaxRecords: 100 }),
    );
    return (r.MetricAlarms ?? []).filter((a) => a.Namespace === "AWS/Billing").length;
  },
};

const outcome = await runPreflight(probe, { region, supportedRegions, reservedConcurrencyThreshold: 1000 });
console.log(formatResults(outcome.results));
// Always the repository root, where the CDK app looks for it.
writeFileSync(join(import.meta.dirname, "..", "preflight-output.json"), JSON.stringify(outcome.output, null, 2));
console.log(`\nWrote preflight-output.json (useReservedConcurrency=${outcome.output.useReservedConcurrency})`);
if (!outcome.ok) {
  console.error("\nPreflight failed. Fix the FAIL items above before deploying.");
  process.exit(1);
}
