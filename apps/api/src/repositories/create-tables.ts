import {
  CreateTableCommand,
  ResourceInUseException,
  waitUntilTableExists,
  type DynamoDBClient,
} from "@aws-sdk/client-dynamodb";
import { TABLE_SPECS } from "@connectflow/persistence";

/** Creates the domain tables from the same definitions CDK deploys. Safe to run twice. */
export async function createTables(
  client: DynamoDBClient,
  tableName: (logicalName: string) => string,
): Promise<string[]> {
  const names: string[] = [];
  for (const spec of TABLE_SPECS) {
    const name = tableName(spec.logicalName);
    try {
      await client.send(
        new CreateTableCommand({
          TableName: name,
          BillingMode: "PAY_PER_REQUEST",
          AttributeDefinitions: [
            { AttributeName: "pk", AttributeType: "S" },
            { AttributeName: "sk", AttributeType: "S" },
          ],
          KeySchema: [
            { AttributeName: "pk", KeyType: "HASH" },
            { AttributeName: "sk", KeyType: "RANGE" },
          ],
          ...(spec.stream
            ? { StreamSpecification: { StreamEnabled: true, StreamViewType: "NEW_AND_OLD_IMAGES" as const } }
            : {}),
        }),
      );
    } catch (error) {
      if (!(error instanceof ResourceInUseException)) throw error;
    }
    await waitUntilTableExists({ client, maxWaitTime: 30 }, { TableName: name });
    names.push(name);
  }
  return names;
}
