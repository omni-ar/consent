import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ArnFormat,
  CfnOutput,
  CustomResource,
  Duration,
  RemovalPolicy,
  Stack,
  Tags,
  type StackProps,
} from "aws-cdk-lib";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { NodejsFunction, OutputFormat } from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as scheduler from "aws-cdk-lib/aws-scheduler";
import * as sfn from "aws-cdk-lib/aws-stepfunctions";
import { Provider } from "aws-cdk-lib/custom-resources";
import type { Construct } from "constructs";
import type { HandlerConfig, Notice } from "@consent/contracts";
import { erasureDefinition } from "@consent/data-plane";

const here = path.dirname(fileURLToPath(import.meta.url));
const ENTRY = path.resolve(here, "../../packages/data-plane/src/lambda.ts");

export interface DataPlaneProps extends StackProps {
  /** "local" (LocalStack), "dev" or a customer stage name. */
  stage: string;
  tenantId: string;
  notice: Notice;
  handlers: HandlerConfig[];
  /** Browser origins allowed to call the citizen API (Privacy Centre, the customer's site). */
  allowedOrigins: string[];
  operatorEmail: string;
  /** Who may sign in to the operator console (the customer's DPO, support). */
  operatorEmails: string[];
  /** Our control plane, where heartbeats go (outbound only). Empty: none. */
  controlPlaneUrl: string;
  /** 86400 in real life; 60 for a time-compressed demo. */
  legalDaySeconds: number;
  /** SMTP for sign-in codes and escalations (Mailpit locally). Empty disables mail. */
  smtp?: { host: string; port: number; from: string };
  /** Object Lock retention for checkpoints. Dev keeps it at 1 day so buckets can be emptied. */
  checkpointRetentionDays: number;
}

/**
 * The data plane: deployed into the customer's AWS account, holds all
 * personal data, talks outbound only (journey.md §7). Free-plan guardrails
 * are part of the design (docs/aws-guardrails.md, journey.md §9): no VPC or
 * NAT, no KMS customer keys, no Secrets Manager, Standard (not Express)
 * workflows, on-demand DynamoDB, Object Lock in GOVERNANCE mode only.
 */
export class DataPlaneStack extends Stack {
  constructor(scope: Construct, id: string, props: DataPlaneProps) {
    super(scope, id, props);
    Tags.of(this).add("project", "consent");
    Tags.of(this).add("consent:stage", props.stage);
    const dev = props.stage !== "prod";

    // ---- Storage ----------------------------------------------------------
    const table = new dynamodb.TableV2(this, "Table", {
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      timeToLiveAttribute: "ttl",
      globalSecondaryIndexes: [
        {
          indexName: "gsi1",
          partitionKey: { name: "gsi1pk", type: dynamodb.AttributeType.STRING },
          sortKey: { name: "gsi1sk", type: dynamodb.AttributeType.STRING },
        },
      ],
      // AWS-owned encryption is free; a customer-managed KMS key isn't (banned list).
      encryption: dynamodb.TableEncryptionV2.dynamoOwnedKey(),
      removalPolicy: dev ? RemovalPolicy.DESTROY : RemovalPolicy.RETAIN,
      deletionProtection: !dev,
    });

    const checkpoints = new s3.Bucket(this, "Checkpoints", {
      objectLockEnabled: true,
      // GOVERNANCE, never COMPLIANCE in dev: COMPLIANCE can't be undone (journey.md §9).
      objectLockDefaultRetention: s3.ObjectLockRetention.governance(
        Duration.days(props.checkpointRetentionDays),
      ),
      versioned: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      lifecycleRules: dev
        ? [
            {
              expiration: Duration.days(30),
              noncurrentVersionExpiration: Duration.days(2),
            },
          ]
        : [],
      // Locked objects can't be deleted by CloudFormation; teardown empties the bucket
      // after retention ends (docs/aws-guardrails.md).
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // ---- Keys and secrets (generated at deploy time, ADR 0001) ------------
    const signingKeyParam = `/consent/${props.stage}/signing-key`;
    const secretsParam = `/consent/${props.stage}/secrets`;
    const paramArn = (name: string) =>
      Stack.of(this).formatArn({
        service: "ssm",
        resource: "parameter",
        resourceName: name.slice(1),
      });

    const fn = (
      name: string,
      handler: string,
      timeout: number,
      extraEnv: Record<string, string> = {},
    ) =>
      new NodejsFunction(this, name, {
        entry: ENTRY,
        handler,
        runtime: lambda.Runtime.NODEJS_22_X,
        // arm64 is cheaper on AWS. LocalStack on an x86 machine would have to
        // emulate it (cold starts over 10 s), so the local stage runs x86_64.
        architecture:
          props.stage === "local"
            ? lambda.Architecture.X86_64
            : lambda.Architecture.ARM_64,
        memorySize: 256,
        // LocalStack starts a container per cold start; give it room locally.
        timeout: Duration.seconds(
          props.stage === "local" ? Math.max(timeout, 60) : timeout,
        ),
        logGroup: new logs.LogGroup(this, `${name}Logs`, {
          retention: logs.RetentionDays.ONE_WEEK,
          removalPolicy: RemovalPolicy.DESTROY,
        }),
        bundling: {
          format: OutputFormat.ESM,
          target: "node22",
          minify: true,
          sourceMap: false,
          // ESM bundles still meet CommonJS dependencies that call require().
          banner:
            "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);",
        },
        environment: {
          TENANT_ID: props.tenantId,
          TABLE_NAME: table.tableName,
          SIGNING_KEY_PARAM: signingKeyParam,
          SECRETS_PARAM: secretsParam,
          HANDLERS_JSON: JSON.stringify(props.handlers),
          ALLOWED_ORIGINS: props.allowedOrigins.join(","),
          LEGAL_DAY_SECONDS: String(props.legalDaySeconds),
          OPERATOR_EMAIL: props.operatorEmail,
          OPERATOR_EMAILS: props.operatorEmails.join(","),
          CONTROL_PLANE_URL: props.controlPlaneUrl,
          DATA_PLANE_VERSION: "0.1.0",
          SMTP_HOST: props.smtp?.host ?? "",
          SMTP_PORT: String(props.smtp?.port ?? 1025),
          MAIL_FROM: props.smtp?.from ?? "",
          NODE_OPTIONS: "--enable-source-maps",
          ...extraEnv,
        },
      });

    const keygenFn = fn("DeployResources", "deployResource", 30);
    keygenFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: [
          "ssm:PutParameter",
          "ssm:GetParameter",
          "ssm:DeleteParameter",
        ],
        resources: [paramArn(signingKeyParam), paramArn(secretsParam)],
      }),
    );
    const provider = new Provider(this, "KeysProvider", {
      onEventHandler: keygenFn,
      logGroup: new logs.LogGroup(this, "KeysProviderLogs", {
        retention: logs.RetentionDays.ONE_WEEK,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
    });
    const keys = new CustomResource(this, "Keys", {
      serviceToken: provider.serviceToken,
      properties: {
        Kind: "keys",
        SigningKeyParam: signingKeyParam,
        SecretsParam: secretsParam,
        HandlerIds: props.handlers.map((h) => h.handlerId),
      },
    });

    // The notice goes into the table at deploy (with Hindi text it is far over
    // Lambda's 4 KB environment limit). A new version re-publishes it.
    table.grantWriteData(keygenFn);
    const noticeResource = new CustomResource(this, "Notice", {
      serviceToken: provider.serviceToken,
      properties: {
        Kind: "notice",
        TableName: table.tableName,
        NoticeJson: JSON.stringify(props.notice),
      },
    });

    const readSecrets = new iam.PolicyStatement({
      actions: ["ssm:GetParameter"],
      resources: [paramArn(signingKeyParam), paramArn(secretsParam)],
    });
    // SecureString uses the AWS-managed aws/ssm key (free); decrypt only via SSM.
    const decryptViaSsm = new iam.PolicyStatement({
      actions: ["kms:Decrypt"],
      resources: [
        Stack.of(this).formatArn({
          service: "kms",
          resource: "alias",
          resourceName: "aws/ssm",
        }),
      ],
      conditions: {
        StringEquals: {
          "kms:ViaService": `ssm.${Stack.of(this).region}.amazonaws.com`,
        },
      },
    });

    // ---- Functions ----------------------------------------------------------
    const apiFn = fn("Api", "api", 10);
    const apiUrl = apiFn.addFunctionUrl({
      // Auth happens in the app (session tokens, HMAC). CORS is the URL's own:
      // it answers preflights for the allowed origins only.
      authType: lambda.FunctionUrlAuthType.NONE,
      cors: {
        allowedOrigins: props.allowedOrigins,
        allowedMethods: [lambda.HttpMethod.GET, lambda.HttpMethod.POST],
        allowedHeaders: ["authorization", "content-type"],
        maxAge: Duration.minutes(10),
      },
    });

    const tasksFn = fn("Tasks", "tasks", 30, { PUBLIC_URL: apiUrl.url });
    const selfTestFn = fn("SelfTest", "selftest", 30);
    const checkpointFn = fn("Checkpoint", "checkpoint", 30, {
      CHECKPOINT_BUCKET: checkpoints.bucketName,
    });

    for (const f of [apiFn, tasksFn, checkpointFn, selfTestFn]) {
      f.addToRolePolicy(readSecrets);
      f.addToRolePolicy(decryptViaSsm);
      f.node.addDependency(keys, noticeResource);
    }
    table.grantReadWriteData(apiFn);
    table.grantReadWriteData(tasksFn);
    table.grantReadData(checkpointFn);
    // The self-test writes a synthetic consent and its own health history.
    table.grantReadWriteData(selfTestFn);
    checkpoints.grantPut(checkpointFn);

    // ---- Erasure workflow ---------------------------------------------------
    // A fixed name lets the API know the ARN without referencing the resource:
    // the machine depends on Tasks, Tasks on the API's URL, so a reference back
    // from the API would be a cycle.
    const machineName = `consent-${props.stage}-erasure`;
    const machineArn = Stack.of(this).formatArn({
      service: "states",
      resource: "stateMachine",
      resourceName: machineName,
      arnFormat: ArnFormat.COLON_RESOURCE_NAME,
    });
    const machine = new sfn.StateMachine(this, "Erasure", {
      stateMachineName: machineName,
      stateMachineType: sfn.StateMachineType.STANDARD,
      definitionBody: sfn.DefinitionBody.fromString(
        Stack.of(this).toJsonString(erasureDefinition(tasksFn.functionArn)),
      ),
      timeout: Duration.days(120),
    });
    tasksFn.grantInvoke(machine.role);
    apiFn.addEnvironment("STATE_MACHINE_ARN", machineArn);
    apiFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["states:StartExecution"],
        resources: [machineArn],
      }),
    );
    // The evidence callback releases waiting steps of this state machine only.
    apiFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["states:SendTaskSuccess"],
        resources: [machineArn],
      }),
    );

    // ---- Hourly signed checkpoint (ADR 0002) -------------------------------
    const schedulerRole = new iam.Role(this, "SchedulerRole", {
      assumedBy: new iam.ServicePrincipal("scheduler.amazonaws.com"),
    });
    checkpointFn.grantInvoke(schedulerRole);
    selfTestFn.grantInvoke(schedulerRole);
    new scheduler.CfnSchedule(this, "HourlyCheckpoint", {
      scheduleExpression: "rate(1 hour)",
      flexibleTimeWindow: { mode: "OFF" },
      target: { arn: checkpointFn.functionArn, roleArn: schedulerRole.roleArn },
    });
    // The heartbeat (journey.md §7): prove the data plane still works, hourly.
    new scheduler.CfnSchedule(this, "HourlySelfTest", {
      scheduleExpression: "rate(1 hour)",
      flexibleTimeWindow: { mode: "OFF" },
      target: { arn: selfTestFn.functionArn, roleArn: schedulerRole.roleArn },
    });

    // ---- Outputs (no secrets, ever) ----------------------------------------
    new CfnOutput(this, "ApiUrl", { value: apiUrl.url });
    new CfnOutput(this, "PublicKey", { value: keys.getAttString("PublicKey") });
    new CfnOutput(this, "TableName", { value: table.tableName });
    new CfnOutput(this, "StateMachineArn", { value: machine.stateMachineArn });
    new CfnOutput(this, "CheckpointBucket", { value: checkpoints.bucketName });
    new CfnOutput(this, "SecretsParameter", { value: secretsParam });
  }
}
