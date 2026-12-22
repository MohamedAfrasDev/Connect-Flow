// Usage: pnpm seed            seeds DynamoDB Local (run pnpm db:create first)
//        pnpm seed --memory   dry run against the in-memory store, no Docker needed
import { createLocalDynamoClient, DynamoItemStore, localTableName } from "@connectflow/api/repositories";
import { InMemoryItemStore } from "@connectflow/persistence";
import { DEMO_ORG_ID, seedDemoOrg } from "./src/seed-demo.js";

const memory = process.argv.includes("--memory");
const store = memory
  ? new InMemoryItemStore()
  : new DynamoItemStore(createLocalDynamoClient(process.env["DYNAMODB_ENDPOINT"]), localTableName("ControlPlane"));

const created = await seedDemoOrg(store);
const where = memory ? "memory (nothing is kept)" : "DynamoDB Local";
console.log(
  created.length
    ? `Seeded ${created.join(" and ")} of "${DEMO_ORG_ID}" in ${where}.`
    : `"${DEMO_ORG_ID}" already seeded.`,
);
