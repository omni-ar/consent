import "server-only";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";

/**
 * The secret data planes sign heartbeats with. From HEARTBEAT_SECRET when set
 * (our control plane in AWS keeps it in its own SSM); locally, read from the
 * LocalStack data plane's bundle with placeholder credentials (never AWS).
 */
let cached: Promise<string[]> | null = null;

export function heartbeatSecrets(): Promise<string[]> {
  if (process.env.HEARTBEAT_SECRET)
    return Promise.resolve([process.env.HEARTBEAT_SECRET]);
  cached ??= (async () => {
    const ssm = new SSMClient({
      endpoint: "http://localhost:4566",
      region: "ap-south-1",
      credentials: { accessKeyId: "test", secretAccessKey: "test" },
    });
    const r = await ssm.send(
      new GetParameterCommand({
        Name: "/consent/local/secrets",
        WithDecryption: true,
      }),
    );
    const s = (
      JSON.parse(r.Parameter?.Value ?? "{}") as { heartbeatSecret?: string }
    ).heartbeatSecret;
    return s ? [s] : [];
  })();
  cached.catch(() => {
    cached = null;
  });
  return cached;
}
