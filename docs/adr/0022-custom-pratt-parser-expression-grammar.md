# ADR-022: Custom Pratt-parser expression grammar

**Status:** Proposed (final decision at M1 exit)

## Context

The expression language needs frozen semantics, bounded evaluation and spans for the editor.

## Alternatives considered

JSONata-like language; JavaScript subset in a sandbox.

## Decision

Default to a custom grammar with a Pratt parser and an allowlisted function library.

## Rationale

Full control of coercion, errors and limits; no eval.

## Consequences

We own the parser, docs and fuzzing.
