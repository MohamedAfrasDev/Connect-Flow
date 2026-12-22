import { assertKeySegment, type OrgScope } from "./scope.js";

/** Primary key of a DynamoDB item (spec section 15). */
export interface ItemKey {
  readonly pk: string;
  readonly sk: string;
}

/** Table names are logical; CDK maps them to physical names. */
export type TableName =
  | "ControlPlane"
  | "Executions"
  | "Credentials"
  | "Delivery"
  | "Realtime";

const seg = assertKeySegment;

/** Zero-padded width of the revision and ordinal parts of an event sort key. */
export const EVENT_REVISION_WIDTH = 10;
export const EVENT_ORDINAL_WIDTH = 4;

function pad(n: number, width: number, label: string): string {
  if (!Number.isInteger(n) || n < 0 || String(n).length > width) {
    throw new RangeError(`${label} must be a non-negative integer of at most ${width} digits`);
  }
  return String(n).padStart(width, "0");
}

// ---- ControlPlane table ----------------------------------------------------

export const controlPlane = {
  org: (s: OrgScope): ItemKey => ({ pk: `ORG#${seg(s.organizationId, "organizationId")}`, sk: "META" }),
  member: (s: OrgScope, userId: string): ItemKey => ({
    pk: `ORG#${seg(s.organizationId, "organizationId")}`,
    sk: `MEMBER#${seg(userId, "userId")}`,
  }),
  workflowIndex: (s: OrgScope, workflowId: string): ItemKey => ({
    pk: `ORG#${seg(s.organizationId, "organizationId")}`,
    sk: `WF#${seg(workflowId, "workflowId")}`,
  }),
  workflowPartition: (s: OrgScope, workflowId: string): string =>
    `ORG#${seg(s.organizationId, "organizationId")}#WF#${seg(workflowId, "workflowId")}`,
  draft: (s: OrgScope, workflowId: string): ItemKey => ({
    pk: controlPlane.workflowPartition(s, workflowId),
    sk: "DRAFT",
  }),
  version: (s: OrgScope, workflowId: string, version: number): ItemKey => ({
    pk: controlPlane.workflowPartition(s, workflowId),
    sk: `VERSION#${pad(version, 6, "version")}`,
  }),
  deploy: (s: OrgScope, workflowId: string, version: number): ItemKey => ({
    pk: controlPlane.workflowPartition(s, workflowId),
    sk: `DEPLOY#${pad(version, 6, "version")}`,
  }),
  trigger: (s: OrgScope, workflowId: string, triggerId: string): ItemKey => ({
    pk: controlPlane.workflowPartition(s, workflowId),
    sk: `TRIGGER#${seg(triggerId, "triggerId")}`,
  }),
} as const;

// ---- Executions table ------------------------------------------------------

export const executions = {
  partition: (s: OrgScope, executionId: string): string =>
    `ORG#${seg(s.organizationId, "organizationId")}#EXEC#${seg(executionId, "executionId")}`,
  meta: (s: OrgScope, executionId: string): ItemKey => ({
    pk: executions.partition(s, executionId),
    sk: "META",
  }),
  task: (s: OrgScope, executionId: string, taskId: string): ItemKey => ({
    pk: executions.partition(s, executionId),
    sk: `TASK#${seg(taskId, "taskId")}`,
  }),
  attempt: (s: OrgScope, executionId: string, taskId: string, attempt: number): ItemKey => ({
    pk: executions.partition(s, executionId),
    sk: `ATTEMPT#${seg(taskId, "taskId")}#${pad(attempt, 4, "attempt")}`,
  }),
  /** Event identity is `revision:ordinal` (amendment A1 #7); the sort key keeps total order. */
  event: (s: OrgScope, executionId: string, revision: number, ordinal: number): ItemKey => ({
    pk: executions.partition(s, executionId),
    sk: `EVENT#${pad(revision, EVENT_REVISION_WIDTH, "revision")}#${pad(ordinal, EVENT_ORDINAL_WIDTH, "ordinal")}`,
  }),
  timer: (s: OrgScope, executionId: string, timerId: string): ItemKey => ({
    pk: executions.partition(s, executionId),
    sk: `TIMER#${seg(timerId, "timerId")}`,
  }),
  approval: (s: OrgScope, executionId: string, approvalId: string): ItemKey => ({
    pk: executions.partition(s, executionId),
    sk: `APPROVAL#${seg(approvalId, "approvalId")}`,
  }),
} as const;

// ---- Credentials table -----------------------------------------------------

export const credentials = {
  credential: (s: OrgScope, credentialId: string): ItemKey => ({
    pk: `ORG#${seg(s.organizationId, "organizationId")}`,
    sk: `CRED#${seg(credentialId, "credentialId")}`,
  }),
} as const;

// ---- Delivery table --------------------------------------------------------

export const delivery = {
  outbox: (s: OrgScope, executionId: string, outboxId: string): ItemKey => ({
    pk: executions.partition(s, executionId),
    sk: `OUTBOX#${seg(outboxId, "outboxId")}`,
  }),
  inbox: (s: OrgScope, executionId: string, commandId: string): ItemKey => ({
    pk: executions.partition(s, executionId),
    sk: `INBOX#${seg(commandId, "commandId")}`,
  }),
  lease: (s: OrgScope, executionId: string, attemptId: string): ItemKey => ({
    pk: executions.partition(s, executionId),
    sk: `LEASE#${seg(attemptId, "attemptId")}`,
  }),
  tenantCapacity: (s: OrgScope): ItemKey => ({
    pk: `TENANT#${seg(s.organizationId, "organizationId")}`,
    sk: "CAPACITY",
  }),
  /** Per-attempt capacity reservation (amendment A1 #1). */
  reservation: (s: OrgScope, attemptId: string): ItemKey => ({
    pk: `TENANT#${seg(s.organizationId, "organizationId")}`,
    sk: `RESERVATION#${seg(attemptId, "attemptId")}`,
  }),
} as const;

// ---- Realtime table --------------------------------------------------------

export const realtime = {
  connection: (connectionId: string): ItemKey => ({
    pk: `CONN#${seg(connectionId, "connectionId")}`,
    sk: "META",
  }),
  subscription: (connectionId: string, executionId: string): ItemKey => ({
    pk: `CONN#${seg(connectionId, "connectionId")}`,
    sk: `SUB#${seg(executionId, "executionId")}`,
  }),
} as const;

/**
 * True if `key` lives in the partition space owned by the scope. The check is
 * exact on the delimiter, so org `a` never matches org `ab`.
 */
export function keyBelongsToScope(scope: OrgScope, key: ItemKey): boolean {
  const id = scope.organizationId;
  const owned = [`ORG#${id}`, `TENANT#${id}`];
  return owned.some((prefix) => key.pk === prefix || key.pk.startsWith(`${prefix}#`));
}
