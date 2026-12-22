# ADR-019: Native runtime as a bounded engineering experiment

**Status:** Accepted

## Context

A custom engine is valuable as an investigation, not as a requirement.

## Alternatives considered

Make native the default; do not build it.

## Decision

Opt-in, scoped to the required experimental capabilities, in its own CDK stack and preset.

## Rationale

The experiment can be cut without losing the platform.

## Consequences

Results are accepted whichever way they point.
