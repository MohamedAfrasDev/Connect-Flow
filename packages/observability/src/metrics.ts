/**
 * Metric hygiene (spec section 18): tenant, user and execution identifiers are
 * high-cardinality, so they go in logs and traces, never in metric dimensions.
 */
const FORBIDDEN_DIMENSIONS = new Set([
  "organizationid",
  "orgid",
  "tenantid",
  "tenant",
  "executionid",
  "taskinstanceid",
  "attemptid",
  "userid",
  "correlationid",
  "traceid",
  "workflowid",
]);

export class HighCardinalityDimensionError extends Error {
  constructor(readonly dimension: string) {
    super(`Metric dimension "${dimension}" is high-cardinality; log it instead`);
    this.name = "HighCardinalityDimensionError";
  }
}

export interface MetricSample {
  readonly name: string;
  readonly value: number;
  readonly unit: "Count" | "Milliseconds" | "Bytes" | "Seconds" | "None";
  readonly dimensions: Readonly<Record<string, string>>;
}

export function metric(
  name: string,
  value: number,
  unit: MetricSample["unit"] = "Count",
  dimensions: Record<string, string> = {},
): MetricSample {
  for (const key of Object.keys(dimensions)) {
    if (FORBIDDEN_DIMENSIONS.has(key.toLowerCase())) throw new HighCardinalityDimensionError(key);
  }
  return { name, value, unit, dimensions };
}
