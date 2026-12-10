import {
  CreateTableCommand,
  DeleteItemCommand,
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  QueryCommand,
  UpdateItemCommand,
  UpdateTimeToLiveCommand,
  waitUntilTableExists,
  ConditionalCheckFailedException,
  type AttributeValue,
} from "@aws-sdk/client-dynamodb";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import {
  ExecutionAlreadyExists,
  SFNClient,
  SendTaskSuccessCommand,
  StartExecutionCommand,
} from "@aws-sdk/client-sfn";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import {
  Checkpoint,
  EvidenceSubmission,
  HandlerConfig,
  Heartbeat,
  Notice,
  RightsRequest,
  type StageEvent,
} from "@consent/contracts";
import { createTransport } from "nodemailer";
import { z } from "zod";
import type {
  DataPlaneSecrets,
  HandlerRegistry,
  HealthStore,
  Mailer,
  OtpRecord,
  OtpStore,
  RequestStore,
  Workflow,
} from "./ports";

/**
 * AWS adapters for the ports. One DynamoDB table holds everything (D46):
 *
 *   ledger entry   T#t#P#p / E#<seq>          (packages/ledger)
 *   ledger head    T#t / H#p                  (packages/ledger)
 *   request        T#t / R#<id>               gsi1: T#t#P#p / R#<id>
 *   counter        T#t / COUNTER#R#<yymm>
 *   task token     T#t / TOKEN#<id>#<handler>
 *   evidence       T#t / EVIDENCE#<id>#<handler>
 *   receipt        T#t / RECEIPT#<id>
 *   one-time code  OTP#<emailHash> / CODE | SENDS#<window>   (ttl)
 *   notice         T#t / NOTICE#CURRENT and NOTICE#<version>   (journey.md §12)
 *   health         T#t / HEALTH#<iso time>                    (ttl 30 days)
 */

const t = (tenantId: string) => `T#${tenantId}`;

export class DynamoRequestStore implements RequestStore {
  constructor(
    private readonly db: DynamoDBClient,
    private readonly table: string,
  ) {}

  private async getItem(pk: string, sk: string) {
    const r = await this.db.send(
      new GetItemCommand({
        TableName: this.table,
        Key: marshall({ pk, sk }),
        ConsistentRead: true,
      }),
    );
    return r.Item ? unmarshall(r.Item) : null;
  }

  async nextRequestId(tenantId: string, yymm: string) {
    const r = await this.db.send(
      new UpdateItemCommand({
        TableName: this.table,
        Key: marshall({ pk: t(tenantId), sk: `COUNTER#R#${yymm}` }),
        UpdateExpression: "ADD n :one",
        ExpressionAttributeValues: marshall({ ":one": 1 }),
        ReturnValues: "UPDATED_NEW",
      }),
    );
    const n = Number(unmarshall(r.Attributes!).n);
    return `RQ-${yymm}-${String(n).padStart(4, "0")}`;
  }

  async create(r: RightsRequest) {
    await this.db.send(
      new PutItemCommand({
        TableName: this.table,
        Item: marshall(
          {
            pk: t(r.tenantId),
            sk: `R#${r.requestId}`,
            gsi1pk: `${t(r.tenantId)}#P#${r.principalId}`,
            gsi1sk: `R#${r.requestId}`,
            version: 1,
            doc: JSON.stringify(r),
          },
          { removeUndefinedValues: true },
        ),
        ConditionExpression: "attribute_not_exists(pk)",
      }),
    );
  }

  async get(tenantId: string, requestId: string) {
    const item = await this.getItem(t(tenantId), `R#${requestId}`);
    return item ? RightsRequest.parse(JSON.parse(String(item.doc))) : null;
  }

  async listFor(tenantId: string, principalId: string) {
    const r = await this.db.send(
      new QueryCommand({
        TableName: this.table,
        IndexName: "gsi1",
        KeyConditionExpression: "gsi1pk = :p AND begins_with(gsi1sk, :r)",
        ExpressionAttributeValues: marshall({
          ":p": `${t(tenantId)}#P#${principalId}`,
          ":r": "R#",
        }),
      }),
    );
    return (r.Items ?? []).map((i) =>
      RightsRequest.parse(JSON.parse(String(unmarshall(i).doc))),
    );
  }

  async listAll(tenantId: string) {
    const out: RightsRequest[] = [];
    let start: Record<string, AttributeValue> | undefined;
    do {
      const r = await this.db.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: "pk = :pk AND begins_with(sk, :r)",
          ExpressionAttributeValues: marshall({
            ":pk": t(tenantId),
            ":r": "R#",
          }),
          ExclusiveStartKey: start,
        }),
      );
      for (const i of r.Items ?? [])
        out.push(RightsRequest.parse(JSON.parse(String(unmarshall(i).doc))));
      start = r.LastEvaluatedKey;
    } while (start);
    return out;
  }

  /** Optimistic read-modify-write on `version`, retried on conflict. */
  private async modify(
    tenantId: string,
    requestId: string,
    change: (r: RightsRequest) => RightsRequest | null,
  ): Promise<RightsRequest> {
    for (let attempt = 0; attempt < 8; attempt++) {
      const item = await this.getItem(t(tenantId), `R#${requestId}`);
      if (!item) throw new Error(`no request ${requestId}`);
      const current = RightsRequest.parse(JSON.parse(String(item.doc)));
      const next = change(current);
      if (!next) return current;
      try {
        await this.db.send(
          new UpdateItemCommand({
            TableName: this.table,
            Key: marshall({ pk: t(tenantId), sk: `R#${requestId}` }),
            UpdateExpression: "SET doc = :doc, version = :next",
            ConditionExpression: "version = :prev",
            ExpressionAttributeValues: marshall({
              ":doc": JSON.stringify(RightsRequest.parse(next)),
              ":next": Number(item.version) + 1,
              ":prev": Number(item.version),
            }),
          }),
        );
        return next;
      } catch (e) {
        if (e instanceof ConditionalCheckFailedException) continue;
        throw e;
      }
    }
    throw new Error(`request ${requestId}: too many concurrent updates`);
  }

  addStage(tenantId: string, requestId: string, stage: StageEvent) {
    return this.modify(tenantId, requestId, (r) =>
      r.stages.some((s) => s.stage === stage.stage)
        ? null
        : { ...r, stages: [...r.stages, stage] },
    );
  }

  async setOutcome(
    tenantId: string,
    requestId: string,
    outcome: NonNullable<RightsRequest["outcome"]>,
  ) {
    await this.modify(tenantId, requestId, (r) => ({ ...r, outcome }));
  }

  async putTaskToken(
    tenantId: string,
    requestId: string,
    handlerId: string,
    token: string,
  ) {
    await this.db.send(
      new PutItemCommand({
        TableName: this.table,
        Item: marshall({
          pk: t(tenantId),
          sk: `TOKEN#${requestId}#${handlerId}`,
          token,
        }),
      }),
    );
  }

  /**
   * Atomic take: a conditional delete that returns the old item. Of two racing
   * callbacks, exactly one deletes it; the other fails the condition and gets
   * null, so a workflow step is never released twice.
   */
  async takeTaskToken(tenantId: string, requestId: string, handlerId: string) {
    try {
      const r = await this.db.send(
        new DeleteItemCommand({
          TableName: this.table,
          Key: marshall({
            pk: t(tenantId),
            sk: `TOKEN#${requestId}#${handlerId}`,
          }),
          ConditionExpression: "attribute_exists(pk)",
          ReturnValues: "ALL_OLD",
        }),
      );
      return r.Attributes ? String(unmarshall(r.Attributes).token) : null;
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) return null;
      throw e;
    }
  }

  async putEvidence(
    tenantId: string,
    e: EvidenceSubmission,
    receivedAt: string,
  ) {
    await this.db.send(
      new PutItemCommand({
        TableName: this.table,
        Item: marshall({
          pk: t(tenantId),
          sk: `EVIDENCE#${e.requestId}#${e.handlerId}`,
          receivedAt,
          doc: JSON.stringify(e),
        }),
      }),
    );
  }

  async listEvidence(tenantId: string, requestId: string) {
    const out: EvidenceSubmission[] = [];
    let start: Record<string, AttributeValue> | undefined;
    do {
      const r = await this.db.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: "pk = :pk AND begins_with(sk, :p)",
          ExpressionAttributeValues: marshall({
            ":pk": t(tenantId),
            ":p": `EVIDENCE#${requestId}#`,
          }),
          ConsistentRead: true,
          ExclusiveStartKey: start,
        }),
      );
      for (const i of r.Items ?? [])
        out.push(
          EvidenceSubmission.parse(JSON.parse(String(unmarshall(i).doc))),
        );
      start = r.LastEvaluatedKey;
    } while (start);
    return out;
  }

  async putReceipt(tenantId: string, requestId: string, receipt: unknown) {
    await this.db
      .send(
        new PutItemCommand({
          TableName: this.table,
          Item: marshall({
            pk: t(tenantId),
            sk: `RECEIPT#${requestId}`,
            doc: JSON.stringify(receipt),
          }),
          ConditionExpression: "attribute_not_exists(pk)",
        }),
      )
      .catch((e) => {
        if (!(e instanceof ConditionalCheckFailedException)) throw e; // first receipt wins
      });
  }

  async getReceipt(tenantId: string, requestId: string) {
    const item = await this.getItem(t(tenantId), `RECEIPT#${requestId}`);
    return item ? JSON.parse(String(item.doc)) : null;
  }
}

/**
 * The published notice lives in the table (journey.md §12), written at deploy
 * time: with its Hindi text it is far over Lambda's 4 KB environment limit.
 * Each version is kept; CURRENT points at the one in force.
 */
export async function putNotice(
  db: DynamoDBClient,
  table: string,
  notice: Notice,
) {
  const n = Notice.parse(notice);
  const doc = JSON.stringify(n);
  for (const sk of [`NOTICE#${n.version}`, "NOTICE#CURRENT"]) {
    await db.send(
      new PutItemCommand({
        TableName: table,
        Item: marshall({ pk: t(n.tenantId), sk, doc }),
      }),
    );
  }
}

export async function loadNotice(
  db: DynamoDBClient,
  table: string,
  tenantId: string,
): Promise<Notice> {
  const r = await db.send(
    new GetItemCommand({
      TableName: table,
      Key: marshall({ pk: t(tenantId), sk: "NOTICE#CURRENT" }),
      ConsistentRead: true,
    }),
  );
  if (!r.Item) throw new Error(`no notice published for ${tenantId}`);
  return Notice.parse(JSON.parse(String(unmarshall(r.Item).doc)));
}

/** Self-test history (journey.md §12, HEALTH#ts), kept 30 days by TTL. */
export class DynamoHealthStore implements HealthStore {
  constructor(
    private readonly db: DynamoDBClient,
    private readonly table: string,
  ) {}

  async put(h: Heartbeat) {
    await this.db.send(
      new PutItemCommand({
        TableName: this.table,
        Item: marshall({
          pk: t(h.tenantId),
          sk: `HEALTH#${h.at}`,
          doc: JSON.stringify(h),
          ttl: Math.floor(Date.parse(h.at) / 1000) + 30 * 86_400,
        }),
      }),
    );
  }

  async recent(tenantId: string, limit: number) {
    const r = await this.db.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: "pk = :pk AND begins_with(sk, :h)",
        ExpressionAttributeValues: marshall({
          ":pk": t(tenantId),
          ":h": "HEALTH#",
        }),
        ScanIndexForward: false,
        Limit: limit,
      }),
    );
    return (r.Items ?? []).map((i) =>
      Heartbeat.parse(JSON.parse(String(unmarshall(i).doc))),
    );
  }
}

export class DynamoOtpStore implements OtpStore {
  constructor(
    private readonly db: DynamoDBClient,
    private readonly table: string,
  ) {}

  async get(h: string): Promise<OtpRecord | null> {
    const r = await this.db.send(
      new GetItemCommand({
        TableName: this.table,
        Key: marshall({ pk: `OTP#${h}`, sk: "CODE" }),
        ConsistentRead: true,
      }),
    );
    if (!r.Item) return null;
    const i = unmarshall(r.Item);
    return {
      codeHash: String(i.codeHash),
      expiresAt: Number(i.expiresAt),
      attempts: Number(i.attempts),
    };
  }

  async put(h: string, rec: OtpRecord) {
    await this.db.send(
      new PutItemCommand({
        TableName: this.table,
        Item: marshall({
          pk: `OTP#${h}`,
          sk: "CODE",
          ...rec,
          ttl: Math.ceil(rec.expiresAt / 1000) + 3600,
        }),
      }),
    );
  }

  async delete(h: string) {
    await this.db.send(
      new DeleteItemCommand({
        TableName: this.table,
        Key: marshall({ pk: `OTP#${h}`, sk: "CODE" }),
      }),
    );
  }

  async countSend(h: string, windowStart: number) {
    const r = await this.db.send(
      new UpdateItemCommand({
        TableName: this.table,
        Key: marshall({ pk: `OTP#${h}`, sk: `SENDS#${windowStart}` }),
        UpdateExpression: "ADD n :one SET #ttl = :ttl",
        ExpressionAttributeNames: { "#ttl": "ttl" },
        ExpressionAttributeValues: marshall({
          ":one": 1,
          ":ttl": Math.ceil(windowStart / 1000) + 2 * 3600,
        }),
        ReturnValues: "UPDATED_NEW",
      }),
    );
    return Number(unmarshall(r.Attributes!).n);
  }
}

export class StepFunctionsWorkflow implements Workflow {
  constructor(
    private readonly sfn: SFNClient,
    private readonly stateMachineArn: string,
  ) {}

  async startErasure(input: { tenantId: string; requestId: string }) {
    try {
      await this.sfn.send(
        new StartExecutionCommand({
          stateMachineArn: this.stateMachineArn,
          // The execution name is the request id: starting twice is a no-op.
          name: input.requestId,
          input: JSON.stringify(input),
        }),
      );
    } catch (e) {
      if (!(e instanceof ExecutionAlreadyExists)) throw e;
    }
  }

  async succeed(taskToken: string, output: unknown) {
    await this.sfn.send(
      new SendTaskSuccessCommand({ taskToken, output: JSON.stringify(output) }),
    );
  }
}

/** The secrets bundle written at deploy time by the key generator (lambda.ts). */
export const SecretsBundle = z.object({
  sessionKey: z.string().min(32),
  emailPepper: z.string().min(32),
  ingestSecrets: z.array(z.string().min(32)).min(1),
  handlerSecrets: z.record(z.string(), z.array(z.string().min(32)).min(1)),
  /** Signs heartbeats to our control plane; we hold the same secret. */
  heartbeatSecret: z.string().min(32).optional(),
});
export type SecretsBundle = z.infer<typeof SecretsBundle>;

export async function loadParameter(
  ssm: SSMClient,
  name: string,
): Promise<string> {
  const r = await ssm.send(
    new GetParameterCommand({ Name: name, WithDecryption: true }),
  );
  const v = r.Parameter?.Value;
  if (!v) throw new Error(`parameter ${name} is empty`);
  return v;
}

export function secretsFrom(bundle: SecretsBundle): DataPlaneSecrets {
  return {
    sessionKey: bundle.sessionKey,
    emailPepper: bundle.emailPepper,
    ingestSecrets: bundle.ingestSecrets,
    heartbeatSecret: bundle.heartbeatSecret,
  };
}

export class BundleHandlerRegistry implements HandlerRegistry {
  constructor(
    private readonly handlers: HandlerConfig[],
    private readonly bundle: SecretsBundle,
  ) {}
  async list() {
    return this.handlers;
  }
  async secrets(_tenantId: string, handlerId: string) {
    return this.bundle.handlerSecrets[handlerId] ?? [];
  }
}

/** Mail over SMTP (Mailpit locally). Without SMTP it refuses, rather than log codes. */
export class SmtpMailer implements Mailer {
  private readonly transport;
  constructor(
    host: string,
    port: number,
    private readonly from: string,
  ) {
    this.transport = createTransport({ host, port, secure: false });
  }
  async send(to: string, subject: string, text: string) {
    await this.transport.sendMail({ from: this.from, to, subject, text });
  }
}

export class DisabledMailer implements Mailer {
  async send(_to: string, subject: string) {
    // Never log the body: it may hold a sign-in code.
    console.warn(
      JSON.stringify({
        level: "warn",
        msg: "mail not configured; not sent",
        subject,
      }),
    );
    throw new Error("mail is not configured");
  }
}

/** Writes a signed checkpoint to the Object Lock bucket (retention comes from the bucket's default). */
export async function writeCheckpoint(
  s3: S3Client,
  bucket: string,
  cp: Checkpoint,
  publicKeys: Record<string, string>,
) {
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: `checkpoints/${cp.tenantId}/${String(cp.number).padStart(12, "0")}.json`,
      Body: JSON.stringify({ checkpoint: cp, publicKeys }, null, 2),
      ContentType: "application/json",
      ChecksumAlgorithm: "SHA256",
    }),
  );
}

/** The single table, for local runs and tests (the CDK stack owns it in AWS). */
export async function createDataPlaneTable(db: DynamoDBClient, table: string) {
  await db.send(
    new CreateTableCommand({
      TableName: table,
      BillingMode: "PAY_PER_REQUEST",
      AttributeDefinitions: [
        { AttributeName: "pk", AttributeType: "S" },
        { AttributeName: "sk", AttributeType: "S" },
        { AttributeName: "gsi1pk", AttributeType: "S" },
        { AttributeName: "gsi1sk", AttributeType: "S" },
      ],
      KeySchema: [
        { AttributeName: "pk", KeyType: "HASH" },
        { AttributeName: "sk", KeyType: "RANGE" },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: "gsi1",
          KeySchema: [
            { AttributeName: "gsi1pk", KeyType: "HASH" },
            { AttributeName: "gsi1sk", KeyType: "RANGE" },
          ],
          Projection: { ProjectionType: "ALL" },
        },
      ],
    }),
  );
  await waitUntilTableExists(
    { client: db, maxWaitTime: 30 },
    { TableName: table },
  );
  await db.send(
    new UpdateTimeToLiveCommand({
      TableName: table,
      TimeToLiveSpecification: { AttributeName: "ttl", Enabled: true },
    }),
  );
}
