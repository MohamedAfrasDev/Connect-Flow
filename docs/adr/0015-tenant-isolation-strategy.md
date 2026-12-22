# ADR-015: Tenant isolation strategy

**Status:** Accepted

## Context

Per-tenant tables or accounts are too expensive for this project.

## Alternatives considered

Table per tenant; account per tenant; one shared table with no key prefixes.

## Decision

Shared tables with tenant-prefixed keys, repository-level scoping (OrgScope) and per-function IAM.

## Rationale

Cheap and uniform.

## Consequences

Needs rigorous cross-tenant tests, generated for every procedure, and an audit in M8.
