# ADR-008: DynamoDB on-demand with a transactional outbox

**Status:** Accepted

## Context

State changes and the intent to send messages must commit atomically.

## Alternatives considered

RDS with a relational outbox; write state then send to SQS directly.

## Decision

Use DynamoDB transactions to commit state, deduplication, event and outbox item together, then relay via Streams.

## Rationale

Atomic state and intent; no instance baseline cost.

## Consequences

100-item and 4 MB transaction limits and at-least-once publication; consumers must be idempotent. Streams retain 24 hours, so a sweep is mandatory.
