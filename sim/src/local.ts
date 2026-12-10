import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";

/**
 * The local stack only: LocalStack (placeholder credentials) and Mailpit.
 * The scenario runner refuses anything that isn't localhost, so it can never
 * drive real AWS by accident (journey.md §10 budget guard).
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const LOCALSTACK = "http://localhost:4566";
const MAILPIT = "http://localhost:8025";

export function localApiUrl(): string {
  const file = path.resolve(here, "../../infra/cdk.out/local-outputs.json");
  const outputs = JSON.parse(readFileSync(file, "utf8")) as Record<
    string,
    { ApiUrl?: string }
  >;
  const url = outputs["ConsentDataPlane-local"]?.ApiUrl;
  if (!url)
    throw new Error(
      "Deploy to LocalStack first: pnpm --filter @consent/infra local:deploy",
    );
  if (
    !/^http:\/\/[a-z0-9.-]+\.localhost\.localstack\.cloud:4566\/?$/.test(url)
  ) {
    throw new Error(`Refusing a non-local data plane: ${url}`);
  }
  return url.replace(/\/$/, "");
}

export function localTableName(): string {
  const file = path.resolve(here, "../../infra/cdk.out/local-outputs.json");
  const outputs = JSON.parse(readFileSync(file, "utf8")) as Record<
    string,
    { TableName?: string }
  >;
  const name = outputs["ConsentDataPlane-local"]?.TableName;
  if (!name) throw new Error("No LocalStack deploy outputs");
  return name;
}

export async function localSecrets(): Promise<{ ingestSecret: string }> {
  const ssm = new SSMClient({
    endpoint: LOCALSTACK,
    region: "ap-south-1",
    credentials: { accessKeyId: "test", secretAccessKey: "test" },
  });
  const r = await ssm.send(
    new GetParameterCommand({
      Name: "/consent/local/secrets",
      WithDecryption: true,
    }),
  );
  const bundle = JSON.parse(r.Parameter?.Value ?? "{}") as {
    ingestSecrets?: string[];
  };
  const ingestSecret = bundle.ingestSecrets?.[0];
  if (!ingestSecret)
    throw new Error("No ingest secret in /consent/local/secrets");
  return { ingestSecret };
}

/** Waits for the sign-in code email to reach Mailpit and returns the code. */
export async function codeFromMailpit(
  to: string,
  timeoutMs = 60_000,
): Promise<string> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const r = await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`,
    );
    const list = (await r.json()) as { messages: { ID: string }[] };
    if (list.messages[0]) {
      const m = (await (
        await fetch(`${MAILPIT}/api/v1/message/${list.messages[0].ID}`)
      ).json()) as {
        Text: string;
      };
      const code = /\b(\d{6})\b/.exec(m.Text)?.[1];
      if (code) return code;
    }
    await new Promise((res) => setTimeout(res, 1000));
  }
  throw new Error(`No sign-in code for ${to} reached Mailpit`);
}
