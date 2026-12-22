// Needs DynamoDB Local: `docker compose up -d dynamodb`, then `pnpm test:int`.
import { beforeAll } from "vitest";
import { createTables } from "../src/repositories/create-tables.js";
import { DynamoItemStore } from "../src/repositories/dynamo-item-store.js";
import { createLocalDynamoClient, localTableName } from "../src/repositories/local-client.js";
import { itemStoreContract } from "./item-store.contract.js";

const client = createLocalDynamoClient(process.env["DYNAMODB_ENDPOINT"]);

beforeAll(async () => {
  await createTables(client, localTableName);
}, 60_000);

itemStoreContract(
  "DynamoDB Local",
  () => new DynamoItemStore(client, localTableName("ControlPlane")),
  `int-${Date.now()}`,
);
