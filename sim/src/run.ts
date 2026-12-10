import {
  ErasureReceipt,
  RightsRequest,
  base64UrlToBytes,
  canonicalJson,
  hexToBytes,
  verifyChain,
} from "@consent/contracts";
import { DynamoDBClient, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { marshall } from "@aws-sdk/util-dynamodb";
import { ConsentServer } from "@consent/sdk/server";
import {
  codeFromMailpit,
  localApiUrl,
  localSecrets,
  localTableName,
} from "./local";

/**
 * Scenario runner (journey.md §10): `pnpm sim <scenario>`, local stack only.
 *
 *   erasure-partial   sign up, withdraw one purpose, ask for erasure, watch the
 *                     handlers erase what they may and keep consultation notes
 *                     under medical-record retention; verify the signed receipt
 *                     and the consent chain.
 *   tamper-detect     change one ledger row directly in DynamoDB, as an
 *                     attacker with database access would; verification
 *                     breaks at exactly that entry.
 */
const step = (n: number, text: string) => console.log(`\n${n}. ${text}`);
const ok = (text: string) => console.log(`   ✓ ${text}`);

async function json<T>(res: Response): Promise<T> {
  const body = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${body.error ?? "error"}`);
  return body;
}

async function erasurePartial() {
  const api = localApiUrl();
  const { ingestSecret } = await localSecrets();
  const clinic = new ConsentServer({ apiUrl: api, ingestSecret });
  const email = `patient.${Date.now()}@example.test`; // reserved test domain, never real

  step(
    1,
    "A patient signs up at Nimbus Care and grants three purposes (server SDK)",
  );
  for (const purpose of ["consultations", "reminders", "analytics"]) {
    await clinic.record(email, purpose, "grant");
  }
  const status = await clinic.status(email);
  ok(
    `consent recorded for ${status.principalId}: ${JSON.stringify(status.consent)}`,
  );

  step(2, "They sign in to the Privacy Centre with an emailed code (Mailpit)");
  await json(
    await fetch(`${api}/v1/auth/start`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    }),
  );
  const code = await codeFromMailpit(email);
  const { token } = await json<{ token: string }>(
    await fetch(`${api}/v1/auth/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, code }),
    }),
  );
  const auth = {
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
  };
  ok("signed in with a 30-minute session");

  step(3, "They withdraw analytics in one step");
  await json(
    await fetch(`${api}/v1/me/consent`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ purposeId: "analytics", action: "withdraw" }),
    }),
  );
  const mine = await json<{ events: never[]; keys: Record<string, string> }>(
    await fetch(`${api}/v1/me/consent`, { headers: auth }),
  );
  const chain = await verifyChain(mine.events, mine.keys);
  ok(
    `${mine.events.length} ledger entries; chain ${chain.ok ? "verifies" : "BROKEN"}, every entry signed: ${chain.links.every((l) => l.signature === "valid")}`,
  );
  if (!chain.ok) throw new Error("consent chain failed to verify");

  step(4, "They ask for their data to be erased");
  const { request } = await json<{ request: RightsRequest }>(
    await fetch(`${api}/v1/me/requests`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ type: "erasure" }),
    }),
  );
  ok(
    `${request.requestId} received; ${request.periodDays}-day period (the clinic's published commitment)`,
  );

  step(
    5,
    "Step Functions sends signed webhooks; the clinic's handlers answer with evidence",
  );
  const deadline = Date.now() + 5 * 60_000;
  let latest: {
    request: RightsRequest;
    receipt: ErasureReceipt | null;
  } | null = null;
  let lastStages = "";
  while (Date.now() < deadline) {
    latest = await json(
      await fetch(`${api}/v1/me/requests/${request.requestId}`, {
        headers: auth,
      }),
    );
    const stages = latest!.request.stages.map((s) => s.stage).join(" → ");
    if (stages !== lastStages) {
      ok(`stages: ${stages}`);
      lastStages = stages;
    }
    if (latest!.receipt) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (!latest?.receipt)
    throw new Error(
      "the erasure did not close within 5 minutes (is the demo clinic running on :3002?)",
    );

  step(
    6,
    "The closing receipt is signed; anyone with the public key can check it",
  );
  const receipt = ErasureReceipt.parse(latest.receipt);
  const { digest, sig, keyId } = receipt;
  const unsigned: Record<string, unknown> = { ...receipt };
  for (const k of ["digest", "keyId", "sig"]) delete unsigned[k];
  const recomputed = Buffer.from(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(canonicalJson(unsigned)),
    ),
  ).toString("hex");
  const keys = (
    await json<{ keys: Record<string, string> }>(await fetch(`${api}/v1/keys`))
  ).keys;
  const key = await crypto.subtle.importKey(
    "spki",
    base64UrlToBytes(keys[keyId]!),
    { name: "Ed25519" },
    false,
    ["verify"],
  );
  const valid =
    recomputed === digest &&
    (await crypto.subtle.verify(
      { name: "Ed25519" },
      key,
      base64UrlToBytes(sig),
      hexToBytes(digest),
    ));
  ok(`receipt signature ${valid ? "valid" : "INVALID"} (${keyId})`);
  for (const e of receipt.erased) ok(`erased: ${e.label.en} (${e.handlerId})`);
  for (const k of receipt.retained)
    ok(
      `kept:   ${k.label.en} (${k.handlerId}): ${k.basis.en} Erase by ${k.eraseBy}`,
    );
  if (!valid) throw new Error("receipt signature failed");
  console.log(
    `\nDone: ${request.requestId} closed with a signed, itemised receipt.`,
  );
}

async function signInAs(api: string, email: string) {
  await json(
    await fetch(`${api}/v1/auth/start`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    }),
  );
  const code = await codeFromMailpit(email);
  const { token } = await json<{ token: string }>(
    await fetch(`${api}/v1/auth/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, code }),
    }),
  );
  return {
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
  };
}

async function tamperDetect() {
  const api = localApiUrl();
  const { ingestSecret } = await localSecrets();
  const clinic = new ConsentServer({ apiUrl: api, ingestSecret });
  const email = `patient.${Date.now()}@example.test`;

  step(
    1,
    "A patient grants three purposes; their chain has three signed entries",
  );
  let principalId = "";
  for (const purpose of ["consultations", "reminders", "marketing"]) {
    principalId = (await clinic.record(email, purpose, "grant")).principalId;
  }
  const auth = await signInAs(api, email);
  const before = await json<{ events: never[]; keys: Record<string, string> }>(
    await fetch(`${api}/v1/me/consent`, { headers: auth }),
  );
  ok(
    `chain ${(await verifyChain(before.events, before.keys)).ok ? "verifies" : "BROKEN"} (${before.events.length} entries)`,
  );

  step(2, "Someone with database access flips entry 2 from grant to withdraw");
  const db = new DynamoDBClient({
    endpoint: "http://localhost:4566",
    region: "ap-south-1",
    credentials: { accessKeyId: "test", secretAccessKey: "test" },
  });
  await db.send(
    new UpdateItemCommand({
      TableName: localTableName(),
      Key: marshall({
        pk: `T#nimbus-care#P#${principalId}`,
        sk: "E#000000000001",
      }),
      UpdateExpression: "SET #a = :w",
      ExpressionAttributeNames: { "#a": "action" },
      ExpressionAttributeValues: marshall({ ":w": "withdraw" }),
    }),
  );
  ok("row changed directly in DynamoDB (no API, no signature)");

  step(3, "The citizen's browser re-verifies the chain");
  const after = await json<{ events: never[]; keys: Record<string, string> }>(
    await fetch(`${api}/v1/me/consent`, { headers: auth }),
  );
  const check = await verifyChain(after.events, after.keys);
  if (check.ok || check.brokenAt !== 1)
    throw new Error(
      `expected a break at entry 2, got ${JSON.stringify(check.brokenAt)}`,
    );
  ok(
    `broken at entry ${check.brokenAt + 1}: its contents no longer match its hash`,
  );
  console.log("\nDone: tampering is visible to anyone who checks.");
}

const scenarios: Record<string, () => Promise<void>> = {
  "erasure-partial": erasurePartial,
  "tamper-detect": tamperDetect,
};
const name = process.argv[2] ?? "";
const run = scenarios[name];
if (!run) {
  console.error(
    `Usage: pnpm sim <scenario>\nScenarios: ${Object.keys(scenarios).join(", ")}`,
  );
  process.exit(1);
}
run().catch((e) => {
  console.error(`\n✗ ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
