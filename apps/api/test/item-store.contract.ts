import {
  ConditionFailedError,
  controlPlane,
  orgScope,
  ScopeViolationError,
  type TenantItemStore,
} from "@connectflow/persistence";
import { describe, expect, it } from "vitest";

/** Behaviour every `TenantItemStore` must share (M0-31). `run` keeps reruns independent. */
export function itemStoreContract(name: string, make: () => TenantItemStore, run = "t"): void {
  const a = orgScope(`${run}-org`);
  const b = orgScope(`${run}-orgb`);

  describe(`${name} item store`, () => {
    it("round-trips and deletes an item", async () => {
      const store = make();
      const key = controlPlane.org(a);
      await store.put(a, key, { schemaVersion: 1, name: "Acme" });
      expect(await store.get(a, key)).toEqual({ schemaVersion: 1, name: "Acme" });
      await store.delete(a, key);
      expect(await store.get(a, key)).toBeUndefined();
    });

    it("refuses to overwrite with ifNotExists", async () => {
      const store = make();
      const key = controlPlane.member(a, "u1");
      await store.put(a, key, { schemaVersion: 1 }, { ifNotExists: true });
      await expect(store.put(a, key, { schemaVersion: 1 }, { ifNotExists: true })).rejects.toThrow(
        ConditionFailedError,
      );
    });

    it("queries one partition by sort-key prefix, in order", async () => {
      const store = make();
      for (const user of ["u3", "u2"]) await store.put(a, controlPlane.member(a, user), { schemaVersion: 1 });
      const found = await store.query(a, controlPlane.org(a).pk, "MEMBER#");
      const sks = found.map((f) => f.key.sk);
      expect(sks).toEqual([...sks].sort());
      expect(sks).toEqual(expect.arrayContaining(["MEMBER#u2", "MEMBER#u3"]));
      expect((await store.query(a, controlPlane.org(a).pk, "")).length).toBeGreaterThanOrEqual(found.length);
    });

    it("never lets one organization reach another's items", async () => {
      const store = make();
      const key = controlPlane.org(b);
      await store.put(b, key, { schemaVersion: 1 });
      await expect(store.get(a, key)).rejects.toThrow(ScopeViolationError);
      await expect(store.query(a, key.pk, "")).rejects.toThrow(ScopeViolationError);
      await expect(store.put(a, key, { schemaVersion: 1 })).rejects.toThrow(ScopeViolationError);
      await expect(store.delete(a, key)).rejects.toThrow(ScopeViolationError);
    });
  });
}
