# ADR-005: Block-structured IR with containers and regions

**Status:** Accepted

## Context

Graph IRs with Join instructions make joins ambiguous and complicate both backends.

## Alternatives considered

Arbitrary DAG with explicit Join; free-form edges across regions.

## Decision

Parallel, choice and map are containers with regions. The join is implicit. An edge crossing a region boundary is E-STRUCT-001.

## Rationale

Simpler lowering to ASL and to dependency counters; deterministic scoping rules.

## Consequences

Less expressive than arbitrary graphs; documented as the portable subset.
