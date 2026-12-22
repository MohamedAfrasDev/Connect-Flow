# ADR-017: Build versus buy strategy

**Status:** Accepted

## Context

Effort should go where the product and the compiler are distinctive.

## Alternatives considered

Build everything; buy a workflow engine.

## Decision

Build the editor, compiler, expression language and connector framework. Use managed services for identity, queues, scheduling, storage and observability.

## Rationale

Focus on differentiating work.

## Consequences

Dependency on AWS service behaviour and quotas.
