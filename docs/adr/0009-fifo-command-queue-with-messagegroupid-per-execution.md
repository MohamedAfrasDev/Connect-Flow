# ADR-009: FIFO command queue with MessageGroupId per execution

**Status:** Accepted

## Context

The native runtime needs ordered, single-writer processing per execution.

## Alternatives considered

Standard queue with optimistic retries only; one queue per execution.

## Decision

One FIFO queue; MessageGroupId is the execution ID.

## Rationale

Per-run ordering without per-run infrastructure.

## Consequences

FIFO deduplication lasts 5 minutes, so persisted command deduplication is the authority, not the queue.
