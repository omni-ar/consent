import { generateKeyPairSync, randomBytes } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { S3Client } from "@aws-sdk/client-s3";
import { SFNClient } from "@aws-sdk/client-sfn";
import {
  DeleteParameterCommand,
  ParameterNotFound,
  PutParameterCommand,
  SSMClient,
} from "@aws-sdk/client-ssm";
import { HandlerConfig, Notice, bytesToBase64Url } from "@consent/contracts";
import { DynamoLedgerStore, Ed25519Signer, Ledger } from "@consent/ledger";
import { newWebhookSecret } from "@consent/webhooks";
import { z } from "zod";
import { createApi } from "./api";
import {
  BundleHandlerRegistry,
  DisabledMailer,
  DynamoHealthStore,
  DynamoOtpStore,
  DynamoRequestStore,
  SecretsBundle,
  SmtpMailer,
  StepFunctionsWorkflow,
  loadNotice,
  loadParameter,
  putNotice,
  secretsFrom,
  writeCheckpoint,
} from "./aws";
import type { Event, Result } from "./http";
import { runSelfTest } from "./selftest";
import { runTask, type TaskDeps } from "./tasks";

/**
 * Lambda entry points. Configuration comes from the environment, validated
 * once per cold start; secrets come from SSM SecureString (ADR 0001), never
 * from environment variables.
 */
const Env = z.object({
  TENANT_ID: z.string().min(1),
  TABLE_NAME: z.string().min(1),
  SIGNING_KEY_PARAM: z.string().min(1),
  SECRETS_PARAM: z.string().min(1),
  HANDLERS_JSON: z.string().min(2),
  ALLOWED_ORIGINS: z.string().default(""),
  PUBLIC_URL: z.string().default(""),
  STATE_MACHINE_ARN: z.string().default(""),
  CHECKPOINT_BUCKET: z.string().default(""),
  OPERATOR_EMAIL: z.string().default("operator@example.invalid"),
  /** Comma-separated: who may sign in to the console. */
  OPERATOR_EMAILS: z.string().default(""),
  CONTROL_PLANE_URL: z.string().default(""),
  DATA_PLANE_VERSION: z.string().default("0.1.0"),
  MAIL_FROM: z.string().default("privacy@example.invalid"),
  SMTP_HOST: z.string().default(""),
  SMTP_PORT: z.coerce.number().int().default(1025),
  LEGAL_DAY_SECONDS: z.coerce.number().int().positive().default(86_400),
  /** Set only on LocalStack: SDK clients talk to it instead of AWS. */
  AWS_ENDPOINT_URL: z.string().optional(),
});

let cached: Promise<TaskDeps> | null = null;

function build(): Promise<TaskDeps> {
  cached ??= (async () => {
    const env = Env.parse(process.env);
    const ssm = new SSMClient({});
    const [pkcs8, bundleJson] = await Promise.all([
      loadParameter(ssm, env.SIGNING_KEY_PARAM),
      loadParameter(ssm, env.SECRETS_PARAM),
    ]);
    const signer = await Ed25519Signer.fromPkcs8(Buffer.from(pkcs8, "base64"));
    const bundle = SecretsBundle.parse(JSON.parse(bundleJson));
    const db = new DynamoDBClient({});
    const notice = await loadNotice(db, env.TABLE_NAME, env.TENANT_ID);
    const now = () => new Date();
    return {
      tenantId: env.TENANT_ID,
      notice,
      ledger: new Ledger(new DynamoLedgerStore(db, env.TABLE_NAME), signer),
      signer,
      requests: new DynamoRequestStore(db, env.TABLE_NAME),
      otp: new DynamoOtpStore(db, env.TABLE_NAME),
      health: new DynamoHealthStore(db, env.TABLE_NAME),
      operatorEmails: env.OPERATOR_EMAILS.split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      version: env.DATA_PLANE_VERSION,
      controlPlaneUrl: env.CONTROL_PLANE_URL,
      mailer: env.SMTP_HOST
        ? new SmtpMailer(env.SMTP_HOST, env.SMTP_PORT, env.MAIL_FROM)
        : new DisabledMailer(),
      workflow: new StepFunctionsWorkflow(
        new SFNClient({}),
        env.STATE_MACHINE_ARN,
      ),
      handlers: new BundleHandlerRegistry(
        z.array(HandlerConfig).parse(JSON.parse(env.HANDLERS_JSON)),
        bundle,
      ),
      secrets: secretsFrom(bundle),
      allowedOrigins: env.ALLOWED_ORIGINS.split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      // The Function URL's CORS config answers preflights and adds the headers.
      corsInFunction: false,
      publicUrl: env.PUBLIC_URL,
      legalDaySeconds: env.LEGAL_DAY_SECONDS,
      now,
      operatorEmail: env.OPERATOR_EMAIL,
      fetch: globalThis.fetch,
    };
  })();
  // A failed cold start must not poison every later invocation.
  cached.catch(() => {
    cached = null;
  });
  return cached;
}

/** Function URL: the data plane's HTTP API. */
export async function api(event: Event): Promise<Result> {
  return createApi(await build()).handle(event);
}

/** Step Functions tasks for the erasure workflow. */
export async function tasks(event: unknown): Promise<unknown> {
  return runTask(await build(), event);
}

/** EventBridge Scheduler, hourly: the self-test and heartbeat. */
export async function selftest(): Promise<unknown> {
  return runSelfTest(await build());
}

/** EventBridge Scheduler: a signed checkpoint into the Object Lock bucket. */
export async function checkpoint(): Promise<{ written: string }> {
  const d = await build();
  const bucket = process.env.CHECKPOINT_BUCKET;
  if (!bucket) throw new Error("CHECKPOINT_BUCKET is not set");
  // Minute-resolution numbers: monotonic without a shared counter.
  const number = Math.floor(Date.now() / 60_000);
  const cp = await d.ledger.checkpoint(d.tenantId, number);
  await writeCheckpoint(
    new S3Client({ forcePathStyle: true }),
    bucket,
    cp,
    await d.ledger.publicKeys(),
  );
  return { written: `${cp.tenantId}/${number}` };
}

/**
 * CloudFormation custom resources, one handler:
 * - `keys`: generates the Ed25519 signing key and the secrets bundle at deploy
 *   time, straight into SSM SecureString (encrypted with the free aws/ssm key).
 *   The private key never appears in the template, the logs or an output; only
 *   the public key is returned.
 * - `notice`: publishes the customer's notice into the table.
 */
type CfnEvent =
  | {
      RequestType: "Create" | "Update" | "Delete";
      PhysicalResourceId?: string;
      ResourceProperties: {
        Kind: "keys";
        SigningKeyParam: string;
        SecretsParam: string;
        HandlerIds: string[];
      };
    }
  | {
      RequestType: "Create" | "Update" | "Delete";
      PhysicalResourceId?: string;
      ResourceProperties: {
        Kind: "notice";
        TableName: string;
        NoticeJson: string;
      };
    };

export async function deployResource(event: CfnEvent) {
  if (event.ResourceProperties.Kind === "notice") {
    const p = event.ResourceProperties;
    const notice = Notice.parse(JSON.parse(p.NoticeJson));
    const id = `consent-notice:${notice.tenantId}`;
    // Published notices are evidence: never deleted with the stack's resource.
    if (event.RequestType !== "Delete") {
      await putNotice(new DynamoDBClient({}), p.TableName, notice);
    }
    return { PhysicalResourceId: id, Data: { Version: notice.version } };
  }
  // Kind was checked above: this is the "keys" resource.
  return keygen(event as KeysEvent);
}

type KeysEvent = Extract<CfnEvent, { ResourceProperties: { Kind: "keys" } }>;

async function keygen(event: KeysEvent) {
  const ssm = new SSMClient({});
  const p = event.ResourceProperties;
  const id = `consent-keys:${p.SigningKeyParam}`;

  if (event.RequestType === "Delete") {
    for (const name of [p.SigningKeyParam, p.SecretsParam]) {
      await ssm.send(new DeleteParameterCommand({ Name: name })).catch((e) => {
        if (!(e instanceof ParameterNotFound)) throw e;
      });
    }
    return { PhysicalResourceId: event.PhysicalResourceId ?? id };
  }

  let publicKey: string;
  try {
    // Existing key (Update, or a re-run): keep it. Rotation is a deliberate step, not a deploy side effect.
    const existing = await loadParameter(ssm, p.SigningKeyParam);
    publicKey = bytesToBase64Url(
      await (
        await Ed25519Signer.fromPkcs8(Buffer.from(existing, "base64"))
      ).publicKey(),
    );
  } catch (e) {
    if (!(e instanceof ParameterNotFound)) throw e;
    const { privateKey, publicKey: pub } = generateKeyPairSync("ed25519");
    await ssm.send(
      new PutParameterCommand({
        Name: p.SigningKeyParam,
        Type: "SecureString",
        Value: privateKey
          .export({ format: "der", type: "pkcs8" })
          .toString("base64"),
        Overwrite: false,
        Description:
          "Consent ledger Ed25519 signing key (PKCS#8, base64). ADR 0001.",
      }),
    );
    publicKey = Buffer.from(
      pub.export({ format: "der", type: "spki" }),
    ).toString("base64url");
  }

  const secret = () => randomBytes(32).toString("base64url");
  let bundle: SecretsBundle;
  try {
    bundle = SecretsBundle.parse(
      JSON.parse(await loadParameter(ssm, p.SecretsParam)),
    );
  } catch (e) {
    if (!(e instanceof ParameterNotFound)) throw e;
    bundle = {
      sessionKey: secret(),
      emailPepper: secret(),
      ingestSecrets: [newWebhookSecret()],
      handlerSecrets: {},
    };
  }
  // New handlers get a secret; existing secrets are never replaced here.
  // Heartbeats to the control plane (added after first release: fill it in for older bundles).
  bundle.heartbeatSecret ??= newWebhookSecret();
  for (const h of p.HandlerIds)
    bundle.handlerSecrets[h] ??= [newWebhookSecret()];
  await ssm.send(
    new PutParameterCommand({
      Name: p.SecretsParam,
      Type: "SecureString",
      Value: JSON.stringify(bundle),
      Overwrite: true,
      Description:
        "Consent data plane secrets (sessions, email pepper, ingest and handler secrets).",
    }),
  );
  return { PhysicalResourceId: id, Data: { PublicKey: publicKey } };
}
