// Usage: pnpm deploy:dev -- -c budgetEmail=you@example.com
// Shows the diff, asks for a typed confirmation, then deploys. Extra arguments go to CDK.
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { join } from "node:path";

const extra = process.argv.slice(2).filter((a) => a !== "--");
const cwd = join(import.meta.dirname, "..", "infra", "cdk");

if (!extra.some((a) => a.startsWith("budgetEmail="))) {
  console.error("Pass -c budgetEmail=<address>. Deploying without it removes the CDK-managed budget.");
  process.exit(1);
}

function cdk(args: string[]): void {
  // Run CDK's JavaScript entry point directly: no shell, so arguments are never reinterpreted.
  const bin = join(cwd, "node_modules", "aws-cdk", "bin", "cdk");
  const result = spawnSync(process.execPath, [bin, ...args, ...extra], { cwd, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

cdk(["diff", "--all"]);
const prompt = createInterface({ input: process.stdin, output: process.stdout });
const answer = await prompt.question('\nType "deploy" to apply these changes: ');
prompt.close();
if (answer.trim() !== "deploy") {
  console.log("Nothing deployed.");
  process.exit(1);
}
// Outputs are printed by CDK at the end of the deploy.
cdk(["deploy", "--all", "--require-approval", "never"]);
