# ADR-003: Single owner per execution

**Status:** Accepted

## Context

Two orchestrators acting on one run would cause split-brain and double effects.

## Alternatives considered

Shared ownership with locking; hand-off between runtimes mid-run.

## Decision

The router pins the runtime once from the immutable version. Exactly one owner progresses a run.

## Rationale

Removes a class of races; invariant 1 in section 05.

## Consequences

No cross-runtime migration; comparison runs are two separate executions.
