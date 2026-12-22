import { executions, keyBelongsToScope, type ItemKey } from "./keys.js";
import {
  ConditionFailedError,
  RevisionConflictError,
  type DurableTimer,
  type ExecutionRecord,
  type ExecutionRepository,
  type StoredItem,
  type TaskDispatchMessage,
  type TaskDispatcher,
  type TenantItemStore,
  type TimerRequest,
  type TransitionCommit,
} from "./ports.js";
import { ScopeViolationError, type OrgScope } from "./scope.js";

function assertInScope(scope: OrgScope, key: ItemKey): void {
  if (!keyBelongsToScope(scope, key)) throw new ScopeViolationError();
}

const compositeKey = (key: ItemKey): string => `${key.pk}\u0000${key.sk}`;

/** In-memory `TenantItemStore` used by unit tests and local mode. */
export class InMemoryItemStore implements TenantItemStore {
  private readonly items = new Map<string, { key: ItemKey; item: StoredItem }>();

  async get(scope: OrgScope, key: ItemKey): Promise<StoredItem | undefined> {
    assertInScope(scope, key);
    return this.items.get(compositeKey(key))?.item;
  }

  async put(
    scope: OrgScope,
    key: ItemKey,
    item: StoredItem,
    options?: { ifNotExists?: boolean },
  ): Promise<void> {
    assertInScope(scope, key);
    const id = compositeKey(key);
    if (options?.ifNotExists && this.items.has(id)) throw new ConditionFailedError();
    this.items.set(id, { key, item });
  }

  async query(
    scope: OrgScope,
    pk: string,
    skPrefix: string,
  ): Promise<Array<{ key: ItemKey; item: StoredItem }>> {
    assertInScope(scope, { pk, sk: "" });
    return [...this.items.values()]
      .filter((e) => e.key.pk === pk && e.key.sk.startsWith(skPrefix))
      .sort((a, b) => (a.key.sk < b.key.sk ? -1 : a.key.sk > b.key.sk ? 1 : 0));
  }

  async delete(scope: OrgScope, key: ItemKey): Promise<void> {
    assertInScope(scope, key);
    this.items.delete(compositeKey(key));
  }
}

/** In-memory `ExecutionRepository` with the same revision semantics as the DynamoDB adapter will have. */
export class InMemoryExecutionRepository implements ExecutionRepository {
  constructor(private readonly store: TenantItemStore = new InMemoryItemStore()) {}

  async findById(scope: OrgScope, executionId: string): Promise<ExecutionRecord | undefined> {
    const item = await this.store.get(scope, executions.meta(scope, executionId));
    return item as ExecutionRecord | undefined;
  }

  async commitTransition(scope: OrgScope, commit: TransitionCommit): Promise<ExecutionRecord> {
    const key = executions.meta(scope, commit.executionId);
    const current = (await this.store.get(scope, key)) as ExecutionRecord | undefined;
    const actual = current?.revision ?? 0;
    if (actual !== commit.expectedRevision) {
      throw new RevisionConflictError(commit.expectedRevision, actual);
    }
    const revision = actual + 1;
    const next = {
      ...commit.next,
      executionId: commit.executionId,
      revision,
      schemaVersion: 1,
    } as ExecutionRecord;
    for (const event of commit.events) {
      await this.store.put(
        scope,
        executions.event(scope, commit.executionId, revision, event.ordinal),
        { schemaVersion: 1, type: event.type, payload: event.payload ?? null },
        { ifNotExists: true },
      );
    }
    await this.store.put(scope, key, next as unknown as StoredItem);
    return next;
  }
}

export class InMemoryTaskDispatcher implements TaskDispatcher {
  readonly sent: Array<{ organizationId: string; message: TaskDispatchMessage }> = [];

  async dispatch(scope: OrgScope, message: TaskDispatchMessage): Promise<void> {
    this.sent.push({ organizationId: scope.organizationId, message });
  }
}

export class InMemoryDurableTimer implements DurableTimer {
  readonly scheduled = new Map<string, TimerRequest>();

  async schedule(scope: OrgScope, timer: TimerRequest): Promise<void> {
    const id = `${scope.organizationId}/${timer.executionId}/${timer.timerId}/${timer.generation}`;
    if (!this.scheduled.has(id)) this.scheduled.set(id, timer);
  }
}
