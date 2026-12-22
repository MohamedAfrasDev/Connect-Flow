import { ConditionalCheckFailedException, type DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import {
  ConditionFailedError,
  keyBelongsToScope,
  ScopeViolationError,
  type ItemKey,
  type OrgScope,
  type StoredItem,
  type TenantItemStore,
} from "@connectflow/persistence";

function assertInScope(scope: OrgScope, key: ItemKey): void {
  if (!keyBelongsToScope(scope, key)) throw new ScopeViolationError();
}

function split(record: Record<string, unknown>): { key: ItemKey; item: StoredItem } {
  const { pk, sk, ...item } = record;
  return { key: { pk: pk as string, sk: sk as string }, item: item as unknown as StoredItem };
}

/** `TenantItemStore` over one DynamoDB table. Reads are strongly consistent. */
export class DynamoItemStore implements TenantItemStore {
  private readonly doc: DynamoDBDocumentClient;

  constructor(
    client: DynamoDBClient,
    private readonly tableName: string,
  ) {
    this.doc = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
  }

  async get(scope: OrgScope, key: ItemKey): Promise<StoredItem | undefined> {
    assertInScope(scope, key);
    const out = await this.doc.send(
      new GetCommand({ TableName: this.tableName, Key: { ...key }, ConsistentRead: true }),
    );
    return out.Item ? split(out.Item).item : undefined;
  }

  async put(scope: OrgScope, key: ItemKey, item: StoredItem, options?: { ifNotExists?: boolean }): Promise<void> {
    assertInScope(scope, key);
    try {
      await this.doc.send(
        new PutCommand({
          TableName: this.tableName,
          // Key last, so an item attribute can never redirect the write to another partition.
          Item: { ...item, pk: key.pk, sk: key.sk },
          ...(options?.ifNotExists ? { ConditionExpression: "attribute_not_exists(pk)" } : {}),
        }),
      );
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) throw new ConditionFailedError();
      throw error;
    }
  }

  async query(scope: OrgScope, pk: string, skPrefix: string): Promise<Array<{ key: ItemKey; item: StoredItem }>> {
    assertInScope(scope, { pk, sk: "" });
    const results: Array<{ key: ItemKey; item: StoredItem }> = [];
    let start: Record<string, unknown> | undefined;
    do {
      const out = await this.doc.send(
        new QueryCommand({
          TableName: this.tableName,
          // DynamoDB rejects an empty begins_with value on a key attribute.
          KeyConditionExpression: skPrefix === "" ? "pk = :pk" : "pk = :pk AND begins_with(sk, :prefix)",
          ExpressionAttributeValues: skPrefix === "" ? { ":pk": pk } : { ":pk": pk, ":prefix": skPrefix },
          ConsistentRead: true,
          ...(start ? { ExclusiveStartKey: start } : {}),
        }),
      );
      results.push(...(out.Items ?? []).map(split));
      start = out.LastEvaluatedKey;
    } while (start);
    return results;
  }

  async delete(scope: OrgScope, key: ItemKey): Promise<void> {
    assertInScope(scope, key);
    await this.doc.send(new DeleteCommand({ TableName: this.tableName, Key: { ...key } }));
  }
}
