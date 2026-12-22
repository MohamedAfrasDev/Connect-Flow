# ADR-016: Runtime parity semantics

**Status:** Accepted

## Context

Different runtimes cannot have identical internals.

## Alternatives considered

Byte-identical histories; no parity claim.

## Decision

Parity means equal normalized outputs, branch decisions, expression results, map ordering and compatible error classes. Cancellation, recovery model, timing and history limits may differ and are documented.

## Rationale

Keeps the comparison fair and testable.

## Consequences

Parity tests never inspect internal state.
