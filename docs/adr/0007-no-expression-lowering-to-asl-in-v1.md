# ADR-007: No expression lowering to ASL in v1

**Status:** Accepted

## Context

Lowering expressions to JSONPath/intrinsics would create a second evaluator with different semantics.

## Alternatives considered

Lower pure expressions to ASL; generate JSONata in states.

## Decision

Run every expression in one shared evaluator package, called through an evaluator Lambda in managed mode.

## Rationale

One semantics everywhere, proven by a three-host differential corpus.

## Consequences

About one extra transition and one Lambda hop per evaluated expression; the benchmarks report it. A later optimization is allowed only for pure path references after a differential test.
