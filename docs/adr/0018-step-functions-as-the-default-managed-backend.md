# ADR-018: Step Functions as the default managed backend

**Status:** Accepted

## Context

Production-oriented workloads need managed durability and long waits.

## Alternatives considered

Express workflows; Temporal; Inngest.

## Decision

Step Functions Standard is the default backend for the demo and for normal execution.

## Rationale

Reduces operational responsibility.

## Consequences

ASL limits (25,000 events, 256 KiB payloads) and AWS lock-in.
