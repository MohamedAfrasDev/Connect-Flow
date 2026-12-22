import { controlPlane, InMemoryItemStore, orgScope } from "@connectflow/persistence";
import { describe, expect, it } from "vitest";
import { DEMO_ORG_ID, seedDemoOrg } from "../src/seed-demo.js";

describe("seed", () => {
  it("creates the demo organization once", async () => {
    const store = new InMemoryItemStore();
    expect(await seedDemoOrg(store)).toEqual(["organization", "owner"]);
    expect(await seedDemoOrg(store)).toEqual([]);
    const scope = orgScope(DEMO_ORG_ID);
    expect(await store.get(scope, controlPlane.org(scope))).toMatchObject({ schemaVersion: 1 });
  });
});
