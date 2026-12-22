# ADR-010: Event-source maximumConcurrency and a per-tenant counter

**Status:** Accepted

## Context

New accounts have low Lambda quotas, and reserved concurrency throttling returns healthy messages to the queue.

## Alternatives considered

Reserved concurrency on every function; permit records per attempt.

## Decision

Throttle workers with event-source maximumConcurrency. Cap tenants with an inFlight counter backed by per-attempt reservations (amendment A1 #1).

## Rationale

Works on low-quota accounts; the counter is corrected only by a version-guarded, individually verified sweep and alarmed.

## Consequences

Logical capacity is not the same as running invocations; physical overlap is bounded and measured.
