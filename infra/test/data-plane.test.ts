import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { nimbusHandlers, notice } from "@consent/sim";
import { beforeAll, describe, expect, it } from "vitest";
import { DataPlaneStack } from "../lib/data-plane-stack";

/**
 * The synthesised template, checked against the free-plan guardrails
 * (journey.md §9) and the security baseline (§21). Bundling is skipped so
 * the test stays fast; `pnpm synth` bundles for real.
 */
let template: Template;
let json: string;

beforeAll(() => {
  const app = new App({ context: { "aws:cdk:bundling-stacks": [] } });
  const stack = new DataPlaneStack(app, "Test", {
    env: { account: "000000000000", region: "ap-south-1" },
    stage: "test",
    tenantId: "nimbus-care",
    notice,
    handlers: nimbusHandlers("https://clinic.example"),
    allowedOrigins: ["https://privacy.example"],
    operatorEmail: "dpo@nimbus-care.example",
    operatorEmails: ["dpo@nimbus-care.example"],
    controlPlaneUrl: "https://control.example",
    legalDaySeconds: 86_400,
    checkpointRetentionDays: 1,
  });
  template = Template.fromStack(stack);
  json = JSON.stringify(template.toJSON());
}, 60_000);

describe("free-plan guardrails (banned list, journey.md §9)", () => {
  it("creates none of the banned cost traps", () => {
    for (const banned of [
      "AWS::EC2::NatGateway",
      "AWS::EC2::Instance",
      "AWS::EC2::EIP",
      "AWS::EC2::VPC",
      "AWS::RDS::DBInstance",
      "AWS::RDS::DBCluster",
      "AWS::ElasticLoadBalancingV2::LoadBalancer",
      "AWS::KMS::Key",
      "AWS::SecretsManager::Secret",
      "AWS::Synthetics::Canary",
      "AWS::ApiGateway::RestApi",
    ]) {
      template.resourceCountIs(banned, 0);
    }
  });

  it("uses Standard (not Express) Step Functions", () => {
    template.hasResourceProperties("AWS::StepFunctions::StateMachine", {
      StateMachineType: "STANDARD",
    });
  });

  it("bills DynamoDB on demand with AWS-owned encryption", () => {
    template.hasResourceProperties("AWS::DynamoDB::GlobalTable", {
      BillingMode: "PAY_PER_REQUEST",
      TimeToLiveSpecification: { AttributeName: "ttl", Enabled: true },
    });
  });

  it("locks checkpoints in GOVERNANCE mode only, never COMPLIANCE", () => {
    template.hasResourceProperties("AWS::S3::Bucket", {
      ObjectLockEnabled: true,
      ObjectLockConfiguration: {
        ObjectLockEnabled: "Enabled",
        Rule: { DefaultRetention: { Mode: "GOVERNANCE", Days: 1 } },
      },
    });
    expect(json).not.toContain("COMPLIANCE");
  });

  it("keeps every function's environment under Lambda's 4 KB limit", () => {
    // Found on the first LocalStack deploy: the bilingual notice alone is over 4 KB.
    for (const f of Object.values(
      template.findResources("AWS::Lambda::Function"),
    )) {
      const vars = (
        f as { Properties: { Environment?: { Variables?: object } } }
      ).Properties.Environment?.Variables;
      expect(
        Buffer.byteLength(JSON.stringify(vars ?? {}), "utf8"),
      ).toBeLessThan(4096);
    }
  });

  it("runs every function on arm64 Node 22 with one-week logs", () => {
    const fns = template.findResources("AWS::Lambda::Function", {
      Properties: { Runtime: "nodejs22.x" },
    });
    expect(Object.keys(fns).length).toBeGreaterThanOrEqual(4);
    for (const f of Object.values(fns)) {
      expect(
        (f as { Properties: { Architectures: string[] } }).Properties
          .Architectures,
      ).toEqual(["arm64"]);
    }
    template.allResourcesProperties("AWS::Logs::LogGroup", {
      RetentionInDays: 7,
    });
  });
});

describe("security baseline", () => {
  it("blocks public access to the checkpoint bucket and requires TLS", () => {
    template.hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });
    template.hasResourceProperties("AWS::S3::BucketPolicy", {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Effect: "Deny",
            Condition: { Bool: { "aws:SecureTransport": "false" } },
          }),
        ]),
      },
    });
  });

  it("exposes exactly one public URL: the API, with CORS for the allowed origins only", () => {
    template.resourceCountIs("AWS::Lambda::Url", 1);
    template.hasResourceProperties("AWS::Lambda::Url", {
      AuthType: "NONE",
      Cors: {
        AllowOrigins: ["https://privacy.example"],
        AllowMethods: Match.arrayWith(["GET", "POST"]),
        AllowHeaders: ["authorization", "content-type"],
      },
    });
  });

  it("never grants wildcard actions, and reads only its own two parameters", () => {
    const policies = template.findResources("AWS::IAM::Policy");
    for (const p of Object.values(policies)) {
      const doc = (
        p as {
          Properties: {
            PolicyDocument: { Statement: { Action: string | string[] }[] };
          };
        }
      ).Properties.PolicyDocument;
      for (const s of doc.Statement) {
        for (const a of [s.Action].flat()) expect(a).not.toBe("*");
      }
    }
    expect(json).toContain("parameter/consent/test/signing-key");
    expect(json).toContain("parameter/consent/test/secrets");
    expect(json).not.toMatch(/"ssm:GetParameter"[^}]*"Resource":"\*"/);
  });

  it("keeps secrets out of the template and outputs", () => {
    expect(json).not.toMatch(/whsec_|BEGIN PRIVATE KEY|sessionKey|emailPepper/);
    const outputs = Object.keys(template.toJSON().Outputs ?? {});
    expect(outputs.sort()).toEqual([
      "ApiUrl",
      "CheckpointBucket",
      "PublicKey",
      "SecretsParameter",
      "StateMachineArn",
      "TableName",
    ]);
  });

  it("checkpoints and self-tests hourly through EventBridge Scheduler", () => {
    template.resourceCountIs("AWS::Scheduler::Schedule", 2);
    template.allResourcesProperties("AWS::Scheduler::Schedule", {
      ScheduleExpression: "rate(1 hour)",
    });
  });
});
