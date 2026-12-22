# ADR-002: Dual runtime behind one IR

**Status:** Accepted

## Context

A fair comparison between managed and custom orchestration needs the same workflow to run on both.

## Alternatives considered

Managed only; native only; two separate compilers from the editor graph.

## Decision

Compile once to a block-structured IR, then to ASL (Step Functions) or a native plan.

## Rationale

One front end, two back ends, and a parity suite that compares normalized outputs.

## Consequences

Costs a second backend and a parity suite. Live executions are never migrated between runtimes.
