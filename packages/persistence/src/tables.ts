import type { TableName } from "./keys.js";

export interface TableSpec {
  readonly logicalName: TableName;
  readonly stream: boolean;
}

/**
 * The five domain tables (spec section 15), shared by CDK and the local table
 * script so they cannot drift. All use `pk` and `sk` string keys; GSIs are
 * added additively by the phase that needs them.
 */
export const TABLE_SPECS: readonly TableSpec[] = [
  { logicalName: "ControlPlane", stream: false },
  { logicalName: "Executions", stream: true },
  { logicalName: "Credentials", stream: false },
  { logicalName: "Delivery", stream: true },
  { logicalName: "Realtime", stream: false },
];
