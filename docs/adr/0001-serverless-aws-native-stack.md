# ADR-001: Serverless, AWS-native stack

**Status:** Accepted

## Context

The project must show practical AWS architecture skill and run on a limited credit balance with no idle baseline cost.

## Alternatives considered

Containers on ECS/EKS; a managed third-party orchestrator only; a portable stack on RDS and Redis.

## Decision

Build on Lambda, DynamoDB, SQS, EventBridge, S3, Cognito, KMS and Step Functions in a single region.

## Rationale

Usage-based pricing, no always-on compute, and the target skills are exercised directly.

## Consequences

AWS lock-in, mitigated by the runtime-independent IR. Serverless is not zero idle cost: sweeps, KMS and storage still bill (section 22).
