# ADR-012: Immutable runtime deployment bindings

**Status:** Accepted

## Context

A running execution must never change implementation underneath it.

## Alternatives considered

Mutable aliases; latest-version references.

## Decision

Each version has one deployment record per backend, referencing a qualified Step Functions version ARN and qualified Lambda version ARNs. Aliases are never execution references.

## Rationale

Same-version comparison on both backends needs no migration; lost publication responses are reconciled by artifact hash.

## Consequences

Requires a publication protocol (conditional create, adopt by hash) and retention of referenced versions.
