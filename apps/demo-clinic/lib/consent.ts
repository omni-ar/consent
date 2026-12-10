import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { ConsentServer } from "@consent/sdk/server";
import { z } from "zod";

/**
 * The clinic's connection to its Consent data plane. In a real customer this
 * backend runs in the same AWS account as the data plane and reads the shared
 * secrets from its own SSM Parameter Store with its IAM role. Locally, it
 * reads them from LocalStack (placeholder credentials, never real AWS).
 */
const Bundle = z.object({
  ingestSecrets: z.array(z.string()).min(1),
  handlerSecrets: z.record(z.string(), z.array(z.string()).min(1)),
});

const LOCAL_OUTPUTS = path.resolve(
  process.cwd(),
  "../../infra/cdk.out/local-outputs.json",
);

function dataPlaneUrl(): string {
  if (process.env.DATA_PLANE_URL) return process.env.DATA_PLANE_URL;
  // Local convenience: the URL the last LocalStack deploy printed.
  const outputs = JSON.parse(readFileSync(LOCAL_OUTPUTS, "utf8")) as Record<
    string,
    { ApiUrl?: string }
  >;
  const url = outputs["ConsentDataPlane-local"]?.ApiUrl;
  if (!url)
    throw new Error("No DATA_PLANE_URL and no LocalStack deploy outputs");
  return url;
}

function ssmClient(): SSMClient {
  const endpoint = process.env.AWS_ENDPOINT_URL ?? "http://localhost:4566";
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(endpoint);
  if (!local) return new SSMClient({});
  return new SSMClient({
    endpoint,
    region: process.env.AWS_REGION ?? "ap-south-1",
    credentials: { accessKeyId: "test", secretAccessKey: "test" },
  });
}

let cached: {
  url: string;
  value: Promise<{
    server: ConsentServer;
    handlerSecrets: Record<string, string[]>;
  }>;
} | null = null;

/**
 * The SDK client and handler secrets, built once per data-plane URL. A local
 * redeploy gives LocalStack a new Function URL; the next call notices and
 * rebuilds instead of talking to a URL that no longer exists.
 */
export function consent() {
  const url = dataPlaneUrl();
  if (cached?.url !== url) {
    const value = (async () => {
      const name =
        process.env.CONSENT_SECRETS_PARAM ?? "/consent/local/secrets";
      const r = await ssmClient().send(
        new GetParameterCommand({ Name: name, WithDecryption: true }),
      );
      const bundle = Bundle.parse(JSON.parse(r.Parameter?.Value ?? "{}"));
      return {
        server: new ConsentServer({
          apiUrl: url,
          ingestSecret: bundle.ingestSecrets[0]!,
        }),
        handlerSecrets: bundle.handlerSecrets,
      };
    })();
    cached = { url, value };
    value.catch(() => {
      if (cached?.value === value) cached = null;
    });
  }
  return cached.value;
}
