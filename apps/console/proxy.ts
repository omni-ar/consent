import {
  SECURITY_HEADERS,
  contentSecurityPolicy,
  newNonce,
} from "@consent/design";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Security headers and a per-request CSP nonce (journey.md §21). The operator
 * console may talk to the customer's data plane; Google Analytics is allowed
 * on the public landing page only, and only when an ID is configured (it
 * still loads only after the visitor agrees).
 */
const dataPlane = process.env.NEXT_PUBLIC_DATA_PLANE_URL
  ? new URL(process.env.NEXT_PUBLIC_DATA_PLANE_URL).origin
  : null;
const analytics = Boolean(process.env.NEXT_PUBLIC_GA_ID);

export function proxy(request: NextRequest) {
  const nonce = newNonce();
  const path = request.nextUrl.pathname;
  const csp = contentSecurityPolicy({
    nonce,
    dev: process.env.NODE_ENV === "development",
    connect: dataPlane && path.startsWith("/console") ? [dataPlane] : [],
    analytics: analytics && path === "/",
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("content-security-policy", csp);
  for (const [k, v] of Object.entries(SECURITY_HEADERS))
    response.headers.set(k, v);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|icon.svg|favicon.ico|api/).*)",
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
};
