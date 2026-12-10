import type {
  APIGatewayProxyEventV2,
  APIGatewayProxyStructuredResultV2,
} from "aws-lambda";
import { z } from "zod";

export type Event = APIGatewayProxyEventV2;
export type Result = APIGatewayProxyStructuredResultV2;

export const MAX_BODY_BYTES = 16 * 1024;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message = code,
  ) {
    super(message);
  }
}

export interface Request {
  method: string;
  path: string;
  params: Record<string, string>;
  headers: Record<string, string>;
  rawBody: string;
  origin: string | undefined;
}

export type Handler = (
  req: Request,
) => Promise<{ status: number; body: unknown }>;

interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  handler: Handler;
}

/** Personal data must never be cached anywhere; API responses are never framed. */
const SECURITY_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "strict-transport-security": "max-age=63072000; includeSubDomains",
};

export class Router {
  private readonly routes: Route[] = [];

  /**
   * @param corsInFunction add CORS headers here. Off when deployed: the
   *   Function URL's own CORS config answers preflights and adds them, and two
   *   Access-Control-Allow-Origin headers would make browsers refuse.
   */
  constructor(
    private readonly allowedOrigins: readonly string[],
    private readonly corsInFunction = true,
  ) {}

  on(method: string, path: string, handler: Handler): this {
    const keys: string[] = [];
    const pattern = new RegExp(
      `^${path.replace(/:([a-zA-Z]+)/g, (_, k: string) => {
        keys.push(k);
        return "([A-Za-z0-9_-]{1,64})";
      })}$`,
    );
    this.routes.push({ method, pattern, keys, handler });
    return this;
  }

  private cors(origin: string | undefined): Record<string, string> {
    if (!this.corsInFunction) return {};
    if (!origin || !this.allowedOrigins.includes(origin)) return {};
    return {
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "authorization,content-type",
      "access-control-max-age": "600",
      vary: "Origin",
    };
  }

  private respond(
    status: number,
    body: unknown,
    origin: string | undefined,
  ): Result {
    return {
      statusCode: status,
      headers: { ...SECURITY_HEADERS, ...this.cors(origin) },
      body: body === null ? "" : JSON.stringify(body),
    };
  }

  async handle(event: Event): Promise<Result> {
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(event.headers ?? {})) {
      if (v !== undefined) headers[k.toLowerCase()] = v;
    }
    const origin = headers["origin"];
    const method = event.requestContext.http.method.toUpperCase();
    const path = event.rawPath;

    if (method === "OPTIONS") return this.respond(204, null, origin);

    try {
      const raw = event.body
        ? event.isBase64Encoded
          ? Buffer.from(event.body, "base64").toString("utf8")
          : event.body
        : "";
      if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
        throw new HttpError(413, "payload_too_large");
      }
      const candidates = this.routes.filter((r) => r.pattern.test(path));
      if (candidates.length === 0) throw new HttpError(404, "not_found");
      const route = candidates.find((r) => r.method === method);
      if (!route) throw new HttpError(405, "method_not_allowed");
      const m = route.pattern.exec(path)!;
      const params = Object.fromEntries(
        route.keys.map((k, i) => [k, m[i + 1]!]),
      );
      const out = await route.handler({
        method,
        path,
        params,
        headers,
        rawBody: raw,
        origin,
      });
      return this.respond(out.status, out.body, origin);
    } catch (e) {
      if (e instanceof HttpError) {
        return this.respond(e.status, { error: e.code }, origin);
      }
      // Log the detail for operators; tell the caller nothing about internals.
      console.error(JSON.stringify({ level: "error", path, error: String(e) }));
      return this.respond(500, { error: "internal_error" }, origin);
    }
  }
}

/** Parses and validates a JSON body; 400 with the failing field names, never values. */
export function parseBody<T>(schema: z.ZodType<T>, raw: string): T {
  let data: unknown;
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    throw new HttpError(400, "invalid_json");
  }
  const r = schema.safeParse(data);
  if (!r.success) {
    const fields = [
      ...new Set(r.error.issues.map((i) => i.path.join(".") || "body")),
    ];
    throw new HttpError(400, `invalid_body:${fields.join(",")}`);
  }
  return r.data;
}

export function bearer(headers: Record<string, string>): string | undefined {
  const h = headers["authorization"];
  return h?.startsWith("Bearer ") ? h.slice(7) : undefined;
}
