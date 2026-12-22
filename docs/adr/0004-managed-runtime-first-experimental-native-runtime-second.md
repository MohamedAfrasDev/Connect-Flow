# ADR-004: Managed runtime first, experimental native runtime second

**Status:** Accepted (supersedes the native-first revision)

## Context

The native engine is the riskiest component. A usable platform must exist even if it slips.

## Alternatives considered

Native first with a thin managed slice; build both in parallel.

## Decision

Build Step Functions first (M2 to M5) and the native runtime afterwards (M6, M7). M1 includes a time-boxed in-memory reducer spike.

## Rationale

A usable platform exists by M5. The spike keeps the IR runtime-independent before it is frozen.

## Consequences

The native runtime is cuttable without losing the platform.
