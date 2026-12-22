import { newCorrelationId, newTraceContext, parseTraceparent, type TraceContext } from "@connectflow/observability";
import type { Container } from "../container.js";
import { CORRELATION_HEADER } from "../errors.js";

/** Authenticated caller. Populated by the auth middleware in M3; always undefined in M0. */
export interface Principal {
  readonly userId: string;
}

export interface Context {
  readonly container: Container;
  readonly correlationId: string;
  readonly trace: TraceContext;
  readonly principal: Principal | undefined;
}

const SAFE_CORRELATION = /^[A-Za-z0-9_.:-]{8,64}$/;

/** Builds the per-request context from lower-cased headers. */
export function buildContext(container: Container, headers: Record<string, string | string[] | undefined>): Context {
  const one = (name: string): string | undefined => {
    const v = headers[name];
    return Array.isArray(v) ? v[0] : v;
  };
  const supplied = one(CORRELATION_HEADER);
  return {
    container,
    correlationId: supplied && SAFE_CORRELATION.test(supplied) ? supplied : newCorrelationId(),
    trace: parseTraceparent(one("traceparent")) ?? newTraceContext(),
    principal: undefined,
  };
}
