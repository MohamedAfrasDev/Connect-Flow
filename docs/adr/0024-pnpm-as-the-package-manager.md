# ADR-024: pnpm as the package manager

**Status:** Accepted

## Context

The starter used npm, but the specification, CI and sandbox commands assume pnpm.

## Alternatives considered

Stay on npm workspaces.

## Decision

Migrate to pnpm workspaces in M0, pinned through the packageManager field.

## Rationale

Matches the specification and gives strict dependency resolution.

## Consequences

Corepack or a global pnpm install is required on developer machines.
