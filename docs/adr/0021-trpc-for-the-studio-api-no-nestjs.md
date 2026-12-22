# ADR-021: tRPC for the Studio API, no NestJS

**Status:** Accepted

## Context

The only first-party client is the Next.js Studio.

## Alternatives considered

NestJS with OpenAPI; REST handlers.

## Decision

tRPC on one Lambda. Webhooks, approval links and OAuth callbacks stay plain HTTP.

## Rationale

Shared types remove codegen and drift; smaller cold starts; less boilerplate.

## Consequences

No built-in OpenAPI or public versioned REST in v1; structure comes from the layering rule. If the API Lambda p95 cold start exceeds about one second after bundling, replace the adapter with a lighter handler layer (amendment A2).
