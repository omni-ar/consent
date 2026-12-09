import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
  GetItemCommand,
  QueryCommand,
  TransactWriteItemsCommand,
  TransactionCanceledException,
  waitUntilTableExists,
  type AttributeValue,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { ConsentEvent, type ChainHead } from "@consent/contracts";
import { ConflictError, type LedgerStore, type StoredHead } from "./store";

/**
 * The ledger in one DynamoDB table (journey.md §12, refined by D46):
 *
 *   consent event   pk = T#<tenant>#P#<principal>   sk = E#<seq, 12 digits>
 *   principal head  pk = T#<tenant>                 sk = H#<principal>
 *
 * The event's sort key IS its sequence number, so `attribute_not_exists(pk)`
 * on the event already refuses a second entry at the same position. The head
 * moves in the same transaction, conditional on the head we read. Either both
 * writes happen or neither: a chain can't fork, even across Lambdas.
 */
export class DynamoLedgerStore implements LedgerStore {
  constructor(
    private readonly client: DynamoDBClient,
    private readonly tableName: string,
  ) {}

  private static chainPk(tenantId: string, principalId: string) {
    return `T#${tenantId}#P#${principalId}`;
  }

  private static eventSk(seq: number) {
    return `E#${String(seq).padStart(12, "0")}`;
  }

  async head(
    tenantId: string,
    principalId: string,
  ): Promise<StoredHead | null> {
    const res = await this.client.send(
      new GetItemCommand({
        TableName: this.tableName,
        Key: marshall({ pk: `T#${tenantId}`, sk: `H#${principalId}` }),
        ConsistentRead: true,
      }),
    );
    if (!res.Item) return null;
    const h = unmarshall(res.Item);
    return { seq: Number(h.seq), hash: String(h.hash) };
  }

  async append(
    event: ConsentEvent,
    expected: StoredHead | null,
  ): Promise<void> {
    const headKey = marshall({
      pk: `T#${event.tenantId}`,
      sk: `H#${event.principalId}`,
    });
    const headWrite = expected
      ? {
          Update: {
            TableName: this.tableName,
            Key: headKey,
            UpdateExpression: "SET #seq = :seq, #hash = :hash",
            ConditionExpression: "#seq = :prevSeq AND #hash = :prevHash",
            ExpressionAttributeNames: { "#seq": "seq", "#hash": "hash" },
            ExpressionAttributeValues: marshall({
              ":seq": event.seq,
              ":hash": event.hash,
              ":prevSeq": expected.seq,
              ":prevHash": expected.hash,
            }),
          },
        }
      : {
          Put: {
            TableName: this.tableName,
            Item: {
              ...headKey,
              ...marshall({
                principalId: event.principalId,
                seq: event.seq,
                hash: event.hash,
              }),
            },
            ConditionExpression: "attribute_not_exists(pk)",
          },
        };
    try {
      await this.client.send(
        new TransactWriteItemsCommand({
          TransactItems: [
            {
              Put: {
                TableName: this.tableName,
                Item: marshall(
                  {
                    pk: DynamoLedgerStore.chainPk(
                      event.tenantId,
                      event.principalId,
                    ),
                    sk: DynamoLedgerStore.eventSk(event.seq),
                    ...event,
                  },
                  { removeUndefinedValues: true },
                ),
                ConditionExpression: "attribute_not_exists(pk)",
              },
            },
            headWrite,
          ],
        }),
      );
    } catch (e) {
      if (
        e instanceof TransactionCanceledException &&
        e.CancellationReasons?.some((r) => r.Code === "ConditionalCheckFailed")
      ) {
        throw new ConflictError();
      }
      throw e;
    }
  }

  async history(
    tenantId: string,
    principalId: string,
  ): Promise<ConsentEvent[]> {
    const items = await this.queryAll(
      DynamoLedgerStore.chainPk(tenantId, principalId),
      "E#",
    );
    // Parse on the way out: a malformed stored entry fails loudly, never
    // silently. zod drops the table's own keys (pk, sk).
    return items.map((e) => ConsentEvent.parse(e));
  }

  async heads(tenantId: string): Promise<ChainHead[]> {
    const items = await this.queryAll(`T#${tenantId}`, "H#");
    return items.map((h) => ({
      principalId: String(h.principalId),
      seq: Number(h.seq),
      hash: String(h.hash),
    }));
  }

  private async queryAll(pk: string, skPrefix: string) {
    const out: Record<string, unknown>[] = [];
    let start: Record<string, AttributeValue> | undefined;
    do {
      const res = await this.client.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: "pk = :pk AND begins_with(sk, :prefix)",
          ExpressionAttributeValues: marshall({
            ":pk": pk,
            ":prefix": skPrefix,
          }),
          ConsistentRead: true,
          ExclusiveStartKey: start,
        }),
      );
      for (const item of res.Items ?? []) out.push(unmarshall(item));
      start = res.LastEvaluatedKey;
    } while (start);
    return out;
  }

  /**
   * Creates the table (on-demand, so idle costs nothing). For local runs and
   * tests only; in AWS the CDK stack owns the table (Week 2).
   */
  static async createTable(
    client: DynamoDBClient,
    tableName: string,
  ): Promise<void> {
    await client.send(
      new CreateTableCommand({
        TableName: tableName,
        BillingMode: "PAY_PER_REQUEST",
        AttributeDefinitions: [
          { AttributeName: "pk", AttributeType: "S" },
          { AttributeName: "sk", AttributeType: "S" },
        ],
        KeySchema: [
          { AttributeName: "pk", KeyType: "HASH" },
          { AttributeName: "sk", KeyType: "RANGE" },
        ],
      }),
    );
    await waitUntilTableExists(
      { client, maxWaitTime: 30 },
      { TableName: tableName },
    );
  }

  static async deleteTable(
    client: DynamoDBClient,
    tableName: string,
  ): Promise<void> {
    await client.send(new DeleteTableCommand({ TableName: tableName }));
  }

  /** Test-only: overwrite a stored entry the way an attacker with table access could. */
  async unsafeTamper(event: ConsentEvent): Promise<void> {
    const { PutItemCommand } = await import("@aws-sdk/client-dynamodb");
    await this.client.send(
      new PutItemCommand({
        TableName: this.tableName,
        Item: marshall(
          {
            pk: DynamoLedgerStore.chainPk(event.tenantId, event.principalId),
            sk: DynamoLedgerStore.eventSk(event.seq),
            ...event,
          },
          { removeUndefinedValues: true },
        ),
      }),
    );
  }
}
