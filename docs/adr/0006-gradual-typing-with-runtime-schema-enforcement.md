# ADR-006: Gradual typing with runtime schema enforcement

**Status:** Accepted

## Context

HTTP bodies and parsed JSON have no static schema, but strict typing would make authoring painful.

## Alternatives considered

Fully static types; no types.

## Decision

Unknown ports are allowed with W-TYPE-UNKNOWN. Declared output schemas are enforced at runtime as SCHEMA_VIOLATION.

## Rationale

Authoring stays flexible while declared contracts fail closed.

## Consequences

Some errors surface at runtime rather than at compile time.
