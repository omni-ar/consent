import {
  ConsentEvent,
  ErasureReceipt,
  RightsRequest,
  type ConsentAction,
  type RequestType,
} from "@consent/contracts";

/**
 * Live mode (journey.md §7): the citizen's browser talks to the customer's
 * data plane directly (CORS), so personal data never passes through our
 * servers. On only when NEXT_PUBLIC_DATA_PLANE_URL is set; otherwise the
 * Privacy Centre stays a prototype on sample data.
 *
 * The session token lives in sessionStorage: gone when the tab closes, 30
 * minutes at most (data plane), never in a cookie our server could see.
 */
export const DATA_PLANE_URL = (
  process.env.NEXT_PUBLIC_DATA_PLANE_URL ?? ""
).replace(/\/$/, "");
export const LIVE = DATA_PLANE_URL.length > 0;

const KEY = "consent.session";

export interface Session {
  token: string;
  principalId: string;
  expiresAt: string;
}

export function readSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const s = JSON.parse(
      sessionStorage.getItem(KEY) ?? "null",
    ) as Session | null;
    if (!s || Date.parse(s.expiresAt) <= Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}

export function saveSession(s: Session) {
  sessionStorage.setItem(KEY, JSON.stringify(s));
}

export function clearSession() {
  sessionStorage.removeItem(KEY);
}

export class LiveError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

async function call<T>(
  path: string,
  init: RequestInit & { session?: Session | null } = {},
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
  if (res.status === 401 && init.session) clearSession();
  if (!res.ok) throw new LiveError(res.status, body.error ?? "error");
  return body;
}

export const live = {
  startSignIn: (email: string) =>
    call<{ sent: boolean }>("/v1/auth/start", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  verify: async (email: string, code: string) => {
    const s = await call<Session>("/v1/auth/verify", {
      method: "POST",
      body: JSON.stringify({ email, code }),
    });
    saveSession(s);
    return s;
  },

  myConsent: async (session: Session) => {
    const r = await call<{ events: unknown[]; keys: Record<string, string> }>(
      "/v1/me/consent",
      { session },
    );
    return { events: r.events.map((e) => ConsentEvent.parse(e)), keys: r.keys };
  },

  setConsent: async (
    session: Session,
    purposeId: string,
    action: ConsentAction,
  ) => {
    const r = await call<{ event: unknown }>("/v1/me/consent", {
      method: "POST",
      session,
      body: JSON.stringify({ purposeId, action }),
    });
    return ConsentEvent.parse(r.event);
  },

  myRequests: async (session: Session) => {
    const r = await call<{ requests: unknown[] }>("/v1/me/requests", {
      session,
    });
    return r.requests.map((x) => RightsRequest.parse(x));
  },

  myRequest: async (session: Session, requestId: string) => {
    const r = await call<{ request: unknown; receipt: unknown }>(
      `/v1/me/requests/${encodeURIComponent(requestId)}`,
      { session },
    );
    return {
      request: RightsRequest.parse(r.request),
      receipt: r.receipt ? ErasureReceipt.parse(r.receipt) : null,
    };
  },

  newRequest: async (session: Session, type: RequestType) => {
    const r = await call<{ request: unknown }>("/v1/me/requests", {
      method: "POST",
      session,
      body: JSON.stringify({ type }),
    });
    return RightsRequest.parse(r.request);
  },
};
