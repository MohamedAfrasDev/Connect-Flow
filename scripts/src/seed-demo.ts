import {
  ConditionFailedError,
  controlPlane,
  orgScope,
  type ItemKey,
  type TenantItemStore,
} from "@connectflow/persistence";

export const DEMO_ORG_ID = "demo";
export const DEMO_USER_ID = "demo-owner";

/** Creates the demo organization and its owner. Safe to run twice; returns what it created. */
export async function seedDemoOrg(store: TenantItemStore): Promise<string[]> {
  const scope = orgScope(DEMO_ORG_ID);
  const items: Array<[string, ItemKey, Record<string, unknown>]> = [
    ["organization", controlPlane.org(scope), { name: "Demo organization" }],
    ["owner", controlPlane.member(scope, DEMO_USER_ID), { role: "owner" }],
  ];
  const created: string[] = [];
  for (const [label, key, attributes] of items) {
    try {
      await store.put(scope, key, { schemaVersion: 1, ...attributes }, { ifNotExists: true });
      created.push(label);
    } catch (error) {
      if (!(error instanceof ConditionFailedError)) throw error;
    }
  }
  return created;
}
