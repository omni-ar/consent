import { DeleteTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { RightsRequest } from "@consent/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DynamoOtpStore,
  DynamoRequestStore,
  createDataPlaneTable,
  loadNotice,
  putNotice,
} from "./aws";
import { NOTICE } from "./test-kit";

/** Against DynamoDB Local only (never AWS); skipped if it isn't running. */
const endpoint = process.env.DYNAMODB_ENDPOINT ?? "http://localhost:8100";
const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(endpoint);
const up =
  isLocal &&
  (await fetch(endpoint, { signal: AbortSignal.timeout(1500) })
    .then(() => true)
    .catch(() => false));
if (!up) console.warn(`DynamoDB Local not reachable at ${endpoint}: skipping`);

describe.skipIf(!up)("DynamoDB adapters against DynamoDB Local", () => {
  const db = new DynamoDBClient({
    endpoint,
    region: "ap-south-1",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });
  const table = `consent-dp-test-${Date.now()}`;
  const T = "nimbus-care";
  const at = "2026-12-10T05:00:00.000Z";
  const request = (id: string, principalId = "p_A") =>
    RightsRequest.parse({
      tenantId: T,
      principalId,
      requestId: id,
      type: "erasure",
      receivedAt: at,
      periodDays: 30,
      legalDaySeconds: 86_400,
      stages: [{ stage: "received", at }],
    });

  beforeAll(async () => {
    await createDataPlaneTable(db, table);
  }, 40_000);
  afterAll(async () => {
    await db.send(new DeleteTableCommand({ TableName: table })).catch(() => {});
  });

  it("numbers requests per month without gaps or repeats under concurrency", async () => {
    const s = new DynamoRequestStore(db, table);
    const ids = await Promise.all(
      Array.from({ length: 10 }, () => s.nextRequestId(T, "2612")),
    );
    expect(new Set(ids).size).toBe(10);
    expect(ids.sort()[9]).toBe("RQ-2612-0010");
  });

  it("stores, finds by principal, and adds each stage once even when racing", async () => {
    const s = new DynamoRequestStore(db, table);
    await s.create(request("RQ-2612-0101"));
    await s.create(request("RQ-2612-0102", "p_B"));
    await expect(s.create(request("RQ-2612-0101"))).rejects.toThrow();
    await Promise.all(
      Array.from({ length: 5 }, () =>
        s.addStage(T, "RQ-2612-0101", { stage: "verified", at }),
      ),
    );
    const r = await s.get(T, "RQ-2612-0101");
    expect(r!.stages.map((x) => x.stage)).toEqual(["received", "verified"]);
    expect((await s.listFor(T, "p_A")).map((x) => x.requestId)).toContain(
      "RQ-2612-0101",
    );
    expect((await s.listFor(T, "p_A")).map((x) => x.requestId)).not.toContain(
      "RQ-2612-0102",
    );
  });

  it("hands a task token to exactly one of two racing callbacks", async () => {
    const s = new DynamoRequestStore(db, table);
    await s.putTaskToken(T, "RQ-2612-0101", "ehr", "tok-1");
    const [a, b] = await Promise.all([
      s.takeTaskToken(T, "RQ-2612-0101", "ehr"),
      s.takeTaskToken(T, "RQ-2612-0101", "ehr"),
    ]);
    expect([a, b].filter(Boolean)).toEqual(["tok-1"]);
  });

  it("keeps evidence per handler and the first receipt", async () => {
    const s = new DynamoRequestStore(db, table);
    await s.putEvidence(
      T,
      { requestId: "RQ-2612-0101", handlerId: "ehr", erased: [], retained: [] },
      at,
    );
    await s.putEvidence(
      T,
      {
        requestId: "RQ-2612-0101",
        handlerId: "accounts",
        erased: [],
        retained: [],
      },
      at,
    );
    expect(
      (await s.listEvidence(T, "RQ-2612-0101")).map((e) => e.handlerId).sort(),
    ).toEqual(["accounts", "ehr"]);
    await s.putReceipt(T, "RQ-2612-0101", { sig: "first" });
    await s.putReceipt(T, "RQ-2612-0101", { sig: "second" });
    expect(await s.getReceipt(T, "RQ-2612-0101")).toEqual({ sig: "first" });
  });

  it("stores one-time codes and counts sends per window", async () => {
    const o = new DynamoOtpStore(db, table);
    await o.put("h1", {
      codeHash: "ab",
      expiresAt: 1_800_000_000_000,
      attempts: 0,
    });
    expect(await o.get("h1")).toEqual({
      codeHash: "ab",
      expiresAt: 1_800_000_000_000,
      attempts: 0,
    });
    expect(await o.countSend("h1", 100)).toBe(1);
    expect(await o.countSend("h1", 100)).toBe(2);
    expect(await o.countSend("h1", 200)).toBe(1);
    await o.delete("h1");
    expect(await o.get("h1")).toBeNull();
  });

  it("publishes the notice into the table and loads the current version", async () => {
    await putNotice(db, table, NOTICE);
    expect(await loadNotice(db, table, "nimbus-care")).toEqual(NOTICE);
    await expect(loadNotice(db, table, "someone-else")).rejects.toThrow(
      /no notice/,
    );
  });
});
