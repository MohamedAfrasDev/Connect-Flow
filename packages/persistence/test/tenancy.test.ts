import { describe, expect, it } from "vitest";
import {
  ConditionFailedError,
  InMemoryDurableTimer,
  InMemoryExecutionRepository,
  InMemoryItemStore,
  InMemoryTaskDispatcher,
  InvalidKeySegmentError,
  RevisionConflictError,
  ScopeViolationError,
  controlPlane,
  delivery,
  executions,
  keyBelongsToScope,
  orgScope,
  realtime,
  type TenantItemStore,
} from "../src/index.js";

const A = orgScope("org-a");
const B = orgScope("org-b");

/** Contract suite: every TenantItemStore implementation must pass this. */
function storeContract(name: string, make: () => TenantItemStore) {
  describe(`TenantItemStore contract: ${name}`, () => {
    it("round-trips an item inside its own scope", async () => {
      const store = make();
      await store.put(A, controlPlane.draft(A, "wf1"), { schemaVersion: 1, revision: 3 });
      expect(await store.get(A, controlPlane.draft(A, "wf1"))).toEqual({ schemaVersion: 1, revision: 3 });
    });

    it("never returns org B items for org A scope", async () => {
      const store = make();
      await store.put(B, controlPlane.draft(B, "wf1"), { schemaVersion: 1, owner: "b" });
      // Same logical IDs, different tenant: different keys, so nothing is found.
      expect(await store.get(A, controlPlane.draft(A, "wf1"))).toBeUndefined();
    });

    it("rejects a key built for another tenant", async () => {
      const store = make();
      const foreign = controlPlane.draft(B, "wf1");
      await expect(store.get(A, foreign)).rejects.toBeInstanceOf(ScopeViolationError);
      await expect(store.put(A, foreign, { schemaVersion: 1 })).rejects.toBeInstanceOf(ScopeViolationError);
      await expect(store.delete(A, foreign)).rejects.toBeInstanceOf(ScopeViolationError);
      await expect(store.query(A, foreign.pk, "")).rejects.toBeInstanceOf(ScopeViolationError);
    });

    it("does not confuse an org whose ID is a prefix of another", async () => {
      const store = make();
      const short = orgScope("org");
      const long = orgScope("org-long");
      await store.put(long, controlPlane.draft(long, "wf"), { schemaVersion: 1 });
      await expect(store.get(short, controlPlane.draft(long, "wf"))).rejects.toBeInstanceOf(ScopeViolationError);
    });

    it("supports conditional create", async () => {
      const store = make();
      const key = controlPlane.deploy(A, "wf1", 4);
      await store.put(A, key, { schemaVersion: 1 }, { ifNotExists: true });
      await expect(store.put(A, key, { schemaVersion: 1 }, { ifNotExists: true })).rejects.toBeInstanceOf(
        ConditionFailedError,
      );
    });

    it("queries one partition by sort-key prefix in order", async () => {
      const store = make();
      for (const v of [2, 10, 1]) {
        await store.put(A, controlPlane.version(A, "wf1", v), { schemaVersion: 1, v });
      }
      const rows = await store.query(A, controlPlane.workflowPartition(A, "wf1"), "VERSION#");
      expect(rows.map((r) => r.item["v"])).toEqual([1, 2, 10]);
    });
  });
}

storeContract("InMemoryItemStore", () => new InMemoryItemStore());

describe("key segments", () => {
  it("rejects delimiter injection", () => {
    expect(() => orgScope("a#WF#b")).toThrow(InvalidKeySegmentError);
    expect(() => controlPlane.draft(A, "x#y")).toThrow(InvalidKeySegmentError);
    expect(() => orgScope("")).toThrow(InvalidKeySegmentError);
  });

  it("freezes the scope object", () => {
    expect(Object.isFrozen(A)).toBe(true);
  });
});

describe("key builders (spec section 15)", () => {
  it("matches the documented key shapes", () => {
    expect(controlPlane.org(A)).toEqual({ pk: "ORG#org-a", sk: "META" });
    expect(controlPlane.member(A, "u1")).toEqual({ pk: "ORG#org-a", sk: "MEMBER#u1" });
    expect(controlPlane.draft(A, "w1")).toEqual({ pk: "ORG#org-a#WF#w1", sk: "DRAFT" });
    expect(controlPlane.version(A, "w1", 7)).toEqual({ pk: "ORG#org-a#WF#w1", sk: "VERSION#000007" });
    expect(executions.meta(A, "e1")).toEqual({ pk: "ORG#org-a#EXEC#e1", sk: "META" });
    expect(executions.attempt(A, "e1", "t1", 2)).toEqual({ pk: "ORG#org-a#EXEC#e1", sk: "ATTEMPT#t1#0002" });
    expect(delivery.tenantCapacity(A)).toEqual({ pk: "TENANT#org-a", sk: "CAPACITY" });
    expect(delivery.reservation(A, "att1")).toEqual({ pk: "TENANT#org-a", sk: "RESERVATION#att1" });
    expect(realtime.subscription("c1", "e1")).toEqual({ pk: "CONN#c1", sk: "SUB#e1" });
  });

  it("zero-pads event keys so lexical order equals numeric order", () => {
    const keys = [
      executions.event(A, "e1", 12, 2),
      executions.event(A, "e1", 2, 1),
      executions.event(A, "e1", 12, 1),
      executions.event(A, "e1", 100, 1),
    ].map((k) => k.sk);
    expect([...keys].sort()).toEqual([
      "EVENT#0000000002#0001",
      "EVENT#0000000012#0001",
      "EVENT#0000000012#0002",
      "EVENT#0000000100#0001",
    ]);
  });

  it("rejects out-of-range numbers", () => {
    expect(() => executions.event(A, "e1", -1, 1)).toThrow(RangeError);
    expect(() => executions.event(A, "e1", 1, 10_000)).toThrow(RangeError);
  });

  it("scope membership check is exact on the delimiter", () => {
    expect(keyBelongsToScope(A, delivery.reservation(A, "x"))).toBe(true);
    expect(keyBelongsToScope(A, { pk: "ORG#org-ab", sk: "META" })).toBe(false);
  });
});

describe("InMemoryExecutionRepository", () => {
  it("commits transitions with revision checks and ordered events", async () => {
    const repo = new InMemoryExecutionRepository();
    const first = await repo.commitTransition(A, {
      executionId: "e1",
      expectedRevision: 0,
      next: { executionId: "e1", status: "QUEUED" },
      events: [
        { ordinal: 1, type: "execution.requested" },
        { ordinal: 2, type: "execution.queued" },
      ],
    });
    expect(first.revision).toBe(1);
    expect((await repo.findById(A, "e1"))?.status).toBe("QUEUED");

    await expect(
      repo.commitTransition(A, {
        executionId: "e1",
        expectedRevision: 0,
        next: { executionId: "e1", status: "RUNNING" },
        events: [],
      }),
    ).rejects.toBeInstanceOf(RevisionConflictError);
  });

  it("does not expose one tenant's execution to another", async () => {
    const repo = new InMemoryExecutionRepository();
    await repo.commitTransition(A, {
      executionId: "e1",
      expectedRevision: 0,
      next: { executionId: "e1", status: "QUEUED" },
      events: [],
    });
    expect(await repo.findById(B, "e1")).toBeUndefined();
  });
});

describe("in-memory ports", () => {
  it("records dispatches with the tenant", async () => {
    const d = new InMemoryTaskDispatcher();
    await d.dispatch(A, { executionId: "e1", taskInstanceId: "t1", attemptId: "a1", queue: "http" });
    expect(d.sent[0]?.organizationId).toBe("org-a");
  });

  it("schedules timers idempotently per generation", async () => {
    const t = new InMemoryDurableTimer();
    const req = { executionId: "e1", timerId: "w1", generation: 1, fireAt: "2026-01-01T00:00:00Z" };
    await t.schedule(A, req);
    await t.schedule(A, req);
    await t.schedule(A, { ...req, generation: 2 });
    expect(t.scheduled.size).toBe(2);
  });
});
