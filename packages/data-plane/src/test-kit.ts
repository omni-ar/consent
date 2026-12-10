import { Notice } from "@consent/contracts";
import { Ed25519Signer, InMemoryLedgerStore, Ledger } from "@consent/ledger";
import { signPayload } from "@consent/webhooks";
import type { Event } from "./http";
import {
  MemoryHealthStore,
  MemoryMailer,
  MemoryOtpStore,
  MemoryRequestStore,
  MemoryWorkflow,
  StaticHandlerRegistry,
} from "./memory";
import type { Deps } from "./ports";
import type { TaskDeps } from "./tasks";

/** Shared fixtures for the data-plane tests (not shipped in the Lambda bundle's hot path). */

export const NOTICE = Notice.parse({
  tenantId: "nimbus-care",
  version: "v001",
  publishedAt: "2026-11-01T04:30:00.000Z",
  fiduciary: {
    name: "Nimbus Care",
    grievanceEmail: "grievance@nimbus-care.example",
  },
  responsePeriods: { access: 30, correction: 30, erasure: 30, grievance: 30 },
  purposes: ["consultations", "analytics"].map((id) => ({
    id,
    name: { en: id, hi: id },
    why: { en: "why", hi: "क्यों" },
    dataItems: [{ en: "item", hi: "चीज़" }],
    retention: { en: "13 months", hi: "13 महीने" },
    ifWithdrawn: { en: "stops", hi: "बंद" },
    exactWording: { en: "wording", hi: "शब्द" },
  })),
});

export const HANDLER_SECRETS = {
  accounts: ["whsec_accounts"],
  ehr: ["whsec_ehr"],
};

export async function makeDeps(start = new Date("2026-12-10T05:00:00.000Z")) {
  let now = start;
  const signer = await Ed25519Signer.generate();
  const store = new InMemoryLedgerStore();
  const mailer = new MemoryMailer();
  const workflow = new MemoryWorkflow();
  const requests = new MemoryRequestStore();
  const deps: TaskDeps = {
    tenantId: "nimbus-care",
    notice: NOTICE,
    ledger: new Ledger(store, signer, {
      now: () => now,
      sleep: async () => {},
    }),
    signer,
    requests,
    otp: new MemoryOtpStore(),
    mailer,
    workflow,
    handlers: new StaticHandlerRegistry(
      [
        {
          handlerId: "accounts",
          url: "https://clinic.example/hooks/accounts",
          categories: ["account"],
        },
        {
          handlerId: "ehr",
          url: "https://clinic.example/hooks/ehr",
          categories: ["records"],
        },
      ],
      HANDLER_SECRETS,
    ),
    secrets: {
      sessionKey: "session-key",
      emailPepper: "pepper",
      ingestSecrets: ["ingest-secret"],
      heartbeatSecret: "heartbeat-secret",
    },
    health: new MemoryHealthStore(),
    operatorEmails: ["dpo@nimbus-care.example"],
    version: "0.1.0",
    controlPlaneUrl: "https://control.example",
    allowedOrigins: ["https://privacy.example"],
    publicUrl: "https://dp.example",
    legalDaySeconds: 86_400,
    now: () => now,
    operatorEmail: "dpo@nimbus-care.example",
    fetch: (async () => new Response(null, { status: 202 })) as typeof fetch,
  };
  return {
    deps,
    store,
    mailer,
    workflow,
    requests,
    signer,
    advance(ms: number) {
      now = new Date(now.getTime() + ms);
    },
    nowSeconds: () => Math.floor(now.getTime() / 1000),
  };
}

/** A Lambda Function URL event. */
export function ev(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Event {
  const raw =
    body === undefined
      ? undefined
      : typeof body === "string"
        ? body
        : JSON.stringify(body);
  return {
    version: "2.0",
    routeKey: "$default",
    rawPath: path,
    rawQueryString: "",
    headers,
    body: raw,
    isBase64Encoded: false,
    requestContext: { http: { method, path } } as Event["requestContext"],
  } as Event;
}

export function signed(secret: string, body: unknown, nowSeconds: number) {
  const raw = JSON.stringify(body);
  return {
    raw,
    header: { "consent-signature": signPayload(secret, raw, nowSeconds) },
  };
}

export type { Deps };
