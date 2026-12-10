import {
  ErasureReceipt,
  EvidenceSubmission,
  Heartbeat,
  RightsRequest,
} from "@consent/contracts";

/**
 * The operator console's client for the customer's data plane. Like the
 * Privacy Centre, the browser talks to the data plane directly: case data
 * never passes through our servers. Operators sign in with an emailed code;
 * the session is kept in sessionStorage (gone when the tab closes, 30 min max).
 */
export const DATA_PLANE_URL = (
  process.env.NEXT_PUBLIC_DATA_PLANE_URL ?? ""
).replace(/\/$/, "");
export const LIVE = DATA_PLANE_URL.length > 0;
const KEY = "consent.ops.session";

export interface OpsSession {
  token: string;
  principalId: string;
  expiresAt: string;
}

export function readOps(): OpsSession | null {
  if (typeof window === "undefined") return null;
  try {
    const s = JSON.parse(
      sessionStorage.getItem(KEY) ?? "null",
    ) as OpsSession | null;
    return s && Date.parse(s.expiresAt) > Date.now() ? s : null;
  } catch {
    return null;
  }
}

export function clearOps() {
  sessionStorage.removeItem(KEY);
}

export class OpsError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

async function call<T>(
  path: string,
  init: RequestInit & { session?: OpsSession | null } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (init.session) headers.authorization = `Bearer ${init.session.token}`;
  const res = await fetch(`${DATA_PLANE_URL}${path}`, {
    ...init,
    headers,
    credentials: "omit",
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (res.status === 401 && init.session) clearOps();
  if (!res.ok) throw new OpsError(res.status, body.error ?? "error");
  return body;
}

export interface CaseFile {
  request: RightsRequest;
  evidence: EvidenceSubmission[];
  receipt: ErasureReceipt | null;
  handlers: { handlerId: string; categories: string[] }[];
}

export const ops = {
  start: (email: string) =>
    call<{ sent: boolean }>("/v1/ops/auth/start", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  verify: async (email: string, code: string) => {
    const s = await call<OpsSession>("/v1/ops/auth/verify", {
      method: "POST",
      body: JSON.stringify({ email, code }),
    });
    sessionStorage.setItem(KEY, JSON.stringify(s));
    return s;
  },
  cases: async (s: OpsSession) =>
    (
      await call<{ requests: unknown[] }>("/v1/ops/requests", { session: s })
    ).requests.map((r) => RightsRequest.parse(r)),
  caseFile: async (s: OpsSession, id: string): Promise<CaseFile> => {
    const r = await call<{
      request: unknown;
      evidence: unknown[];
      receipt: unknown;
      handlers: CaseFile["handlers"];
    }>(`/v1/ops/requests/${encodeURIComponent(id)}`, { session: s });
    return {
      request: RightsRequest.parse(r.request),
      evidence: r.evidence.map((e) => EvidenceSubmission.parse(e)),
      receipt: r.receipt ? ErasureReceipt.parse(r.receipt) : null,
      handlers: r.handlers,
    };
  },
  exportFile: (s: OpsSession, id: string) =>
    call<Record<string, unknown>>(
      `/v1/ops/requests/${encodeURIComponent(id)}/export`,
      { session: s },
    ),
  health: async (s: OpsSession) =>
    (
      await call<{ heartbeats: unknown[] }>("/v1/ops/health", { session: s })
    ).heartbeats.map((h) => Heartbeat.parse(h)),
  keys: () => call<{ keys: Record<string, string> }>("/v1/keys"),
};
