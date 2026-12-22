# ADR-023: Studio state: command-pattern store on Zustand

**Status:** Proposed (final decision at the start of M3)

## Context

Only a command engine may mutate the editable graph; undo and redo are required.

## Alternatives considered

Plain Zustand slices; Redux; Yjs from the start.

## Decision

Command engine with apply and invert, writing to a Zustand graph store; separate UI store and TanStack Query for server state.

## Rationale

Matches the state-isolation table in section 07.

## Consequences

More upfront structure than plain slices.
