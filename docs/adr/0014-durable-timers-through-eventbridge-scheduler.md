# ADR-014: Durable timers through EventBridge Scheduler

**Status:** Accepted

## Context

Lambda must never sleep, and delayed FIFO messages are limited.

## Alternatives considered

Delayed SQS messages; Step Functions Wait for native runs; a polling table.

## Decision

Deterministic one-time schedules, a generation number checked by the reducer, and a sweep for missed timers.

## Rationale

Durable and cheap; a late or duplicate fire is harmless.

## Consequences

Minute-level precision: specify a tolerance, not exact seconds.
