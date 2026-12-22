// Usage: pnpm db:create  (DynamoDB Local only: docker compose up -d dynamodb)
import { createLocalDynamoClient, createTables, localTableName } from "@connectflow/api/repositories";

const client = createLocalDynamoClient(process.env["DYNAMODB_ENDPOINT"]);
const names = await createTables(client, localTableName);
console.log(`Tables ready: ${names.join(", ")}`);
