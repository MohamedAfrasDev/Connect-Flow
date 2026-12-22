# ADR-013: External side-effect reconciliation

**Status:** Accepted

## Context

Exactly-once external effects are impossible; retries on ambiguous writes can duplicate them.

## Alternatives considered

Retry everything; never retry writes; claim exactly-once.

## Decision

Connectors declare an effect type. Retries apply only to reads and idempotent writes. Ambiguous outcomes become UNKNOWN_OUTCOME and need an operator.

## Rationale

Honest guarantees and a defined operator workflow (retry decision matrix, amendment A1 #5).

## Consequences

Needs an operator UI and, for managed mode, terminate-and-recover with recoveryOf.
