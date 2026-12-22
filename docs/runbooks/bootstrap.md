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
pnpm --filter @connectflow/cdk exec cdk bootstrap aws://<account-id>/<region> --qualifier cflow --toolkit-stack-name CDKToolkit-cflow
```

The qualifier `cflow` is pinned in `infra/cdk/lib/bootstrap.ts` (and the stack name in `cdk.json`), so this bootstrap stays separate from any default one in the account. The deploy and diff roles must be allowed to assume the `cdk-cflow-*` roles.

## 4. Preflight

```
pnpm preflight
```

It checks credentials, region, bootstrap version, the Lambda concurrency quota (and writes `useReservedConcurrency` to `preflight-output.json`), the budget and the billing alarm. CDK reads that file on your next `cdk diff` or `cdk deploy` for the same account and region; a `-c useReservedConcurrency=...` flag overrides it.

## 5. GitHub OIDC deploy role (CI)

Create an IAM OIDC identity provider for `token.actions.githubusercontent.com` and a role whose trust policy is limited to this repository and the `main` branch / `dev` environment. Start with the minimum needed for `cdk deploy`; M9 replaces it with a least-privilege policy generated from a real deploy. Store the role ARN in the repository variable `AWS_DEPLOY_ROLE_ARN` and the region in `AWS_REGION`. Also add the secret `BUDGET_EMAIL` (the deploy job fails without it), and set the variable `USE_RESERVED_CONCURRENCY` to the value preflight reported.

For the `cdk diff` comment on pull requests, create a second, read-only role limited to this repository's pull requests (it needs to read CloudFormation stacks and assume the CDK lookup role) and store its ARN in `AWS_DIFF_ROLE_ARN`.

## 6. First deploy

```
pnpm --filter @connectflow/api build
pnpm --filter @connectflow/cdk exec cdk diff -c budgetEmail=you@example.com
pnpm --filter @connectflow/cdk exec cdk deploy --all -c budgetEmail=you@example.com
```

Review the diff first: IAM, removal policies and new resources.

Pass `-c budgetEmail=...` on every later deploy too. A deploy without it removes the CDK-managed budget.

## Local data (needs Docker)

```
docker compose up -d dynamodb
pnpm db:create
pnpm seed
pnpm test:int
```

`pnpm seed --memory` is a dry run that needs no Docker.
