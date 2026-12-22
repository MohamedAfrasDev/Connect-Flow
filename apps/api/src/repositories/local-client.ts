import { DynamoDBClient } from "@aws-sdk/client-dynamodb";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Table name used on the local emulator. */
export const localTableName = (logicalName: string): string => `local-${logicalName}`;

/**
 * Client for DynamoDB Local only. Refuses any other host so that local scripts
 * and integration tests can never write to a real account.
 */
export function createLocalDynamoClient(endpoint = "http://localhost:8000"): DynamoDBClient {
  if (!LOOPBACK.has(new URL(endpoint).hostname)) {
    throw new Error(`DynamoDB Local endpoint must be on this machine, got ${endpoint}`);
  }
  return new DynamoDBClient({
    endpoint,
    region: "local",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });
}
