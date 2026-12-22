import type { ItemKey } from "./keys.js";
import type { OrgScope } from "./scope.js";

/** Generic item. `schemaVersion` is mandatory on every stored item (section 23 migrations). */
export interface StoredItem {
  readonly schemaVersion: number;
  readonly [attribute: string]: unknown;
}

/**
 * Tenant-scoped item store. Implementations must reject any key that does not
 * belong to `scope` with a `ScopeViolationError`.
 */
export interface TenantItemStore {
  get(scope: OrgScope, key: ItemKey): Promise<StoredItem | undefined>;
  /** Fails with `ConditionFailedError` when `ifNotExists` is set and the item exists. */
  put(scope: OrgScope, key: ItemKey, item: StoredItem, options?: { ifNotExists?: boolean }): Promise<void>;
  /** Items in one partition whose sort key starts with `skPrefix`, in sort-key order. */
  query(scope: OrgScope, pk: string, skPrefix: string): Promise<Array<{ key: ItemKey; item: StoredItem }>>;
  delete(scope: OrgScope, key: ItemKey): Promise<void>;
}

export class ConditionFailedError extends Error {
  constructor(message = "Condition failed") {
    super(message);
    this.name = "ConditionFailedError";
  }
}

export class RevisionConflictError extends Error {
  constructor(
    readonly expected: number,
    readonly actual: number,
  ) {
    super(`Revision conflict: expected ${expected}, found ${actual}`);
    this.name = "RevisionConflictError";
  }
}

// ---- Domain ports (section 08 clean architecture boundaries) ----------------

export interface ExecutionRecord {
  readonly executionId: string;
  readonly revision: number;
  readonly status: string;
  readonly [attribute: string]: unknown;
}

export interface ExecutionEventRecord {
  readonly ordinal: number;
  readonly type: string;
  readonly payload?: unknown;
}

export interface TransitionCommit {
  readonly executionId: string;
  readonly expectedRevision: number;
  readonly next: { readonly status: string; readonly [attribute: string]: unknown };
  readonly events: readonly ExecutionEventRecord[];
}

export interface ExecutionRepository {
  findById(scope: OrgScope, executionId: string): Promise<ExecutionRecord | undefined>;
  /** Atomically moves the execution to `expectedRevision + 1`, or throws `RevisionConflictError`. */
  commitTransition(scope: OrgScope, commit: TransitionCommit): Promise<ExecutionRecord>;
}

export interface TaskDispatchMessage {
  readonly executionId: string;
  readonly taskInstanceId: string;
  readonly attemptId: string;
  readonly queue: string;
  readonly payload?: unknown;
}

export interface TaskDispatcher {
  dispatch(scope: OrgScope, message: TaskDispatchMessage): Promise<void>;
}

export interface TimerRequest {
  readonly executionId: string;
  readonly timerId: string;
  readonly generation: number;
  readonly fireAt: string;
}

export interface DurableTimer {
  /** Idempotent by (executionId, timerId, generation). */
  schedule(scope: OrgScope, timer: TimerRequest): Promise<void>;
}
