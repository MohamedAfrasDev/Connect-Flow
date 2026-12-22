# Runbook: bootstrap an AWS account for ConnectFlow

One-time setup per account and region. Never use long-lived access keys in CI.

## 1. Local tools

Node 22 or newer (24 in CI), Corepack-enabled pnpm, AWS CLI v2, Docker (only for integration tests).

```
corepack enable
pnpm install
```

## 2. Billing guardrails (before the first deploy)

1. Enable billing alerts and create a CloudWatch alarm on `EstimatedCharges` in `us-east-1`.
2. Create an AWS Budget with email alerts at 25, 50 and 80 percent of your limit. Budgets alert but never stop spend.
3. Check the coverage and expiry of any promotional credit.

## 3. CDK bootstrap

```
pnpm exec cdk bootstrap aws://<account-id>/<region>
```

## 4. Preflight

```
pnpm preflight
```

It checks credentials, region, bootstrap version, the Lambda concurrency quota (and writes `useReservedConcurrency` to `preflight-output.json`), the budget and the billing alarm.

## 5. GitHub OIDC deploy role (CI)

Create an IAM OIDC identity provider for `token.actions.githubusercontent.com` and a role whose trust policy is limited to this repository and the `main` branch / `dev` environment. Start with the minimum needed for `cdk deploy`; M9 replaces it with a least-privilege policy generated from a real deploy. Store the role ARN in the repository variable `AWS_DEPLOY_ROLE_ARN` and the region in `AWS_REGION`.

## 6. First deploy

```
pnpm --filter @connectflow/api build
pnpm --filter @connectflow/cdk exec cdk diff -c budgetEmail=you@example.com
pnpm --filter @connectflow/cdk exec cdk deploy --all -c budgetEmail=you@example.com
```

Review the diff first: IAM, removal policies and new resources.
