# ADR-011: Reduced BYOC (deploy, destroy, cleanup, recorded demo)

**Status:** Accepted

## Context

A solo builder must finish and prove the deployment story.

## Alternatives considered

A full guided installer; hosted multi-tenant only.

## Decision

Documented cdk deploy and destroy, preflight and cleanup scripts, and a recorded demo. The setup CLI is a stretch item.

## Rationale

Finishable and verifiable.

## Consequences

No promise of zero residual charge; the cleanup report lists what remains.
