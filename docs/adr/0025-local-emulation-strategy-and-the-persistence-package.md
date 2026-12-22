# ADR-025: Local emulation strategy and the persistence package

**Status:** Accepted

## Context

Fast feedback needs local mode, and the tenant-scoped repository must be shared by the API and the workers.

## Alternatives considered

LocalStack; a hosted dev stack only; repository code inside apps/api.

## Decision

In-memory adapters for unit tests and local mode, DynamoDB Local, ElasticMQ and MinIO for integration tests, and a personal sandbox stack for real AWS. Add a pure packages/persistence package holding key builders, OrgScope, repository ports and the in-memory adapters.

## Rationale

Avoids LocalStack licensing and drift; workers in backend-native can reuse the same scoped keys.

## Consequences

The persistence package is a small addition to the layout in section 25 of the specification. DynamoDB adapters join it in M2.
