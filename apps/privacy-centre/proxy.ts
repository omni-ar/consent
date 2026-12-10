import {
  SECURITY_HEADERS,
  contentSecurityPolicy,
  newNonce,
} from "@consent/design";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Security headers and a per-request CSP nonce for every page (journey.md
 * §21). In live mode the page may also talk to the customer's data plane,
 * and nothing else: a script injected anywhere can't phone home.
 */
const dataPlane = process.env.NEXT_PUBLIC_DATA_PLANE_URL
  ? new URL(process.env.NEXT_PUBLIC_DATA_PLANE_URL).origin
  : null;

export function proxy(request: NextRequest) {
  const nonce = newNonce();
  const csp = contentSecurityPolicy({
    nonce,
    dev: process.env.NODE_ENV === "development",
    connect: dataPlane ? [dataPlane] : [],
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
  // Pages only: static assets and image files don't need a nonce.
  matcher: [
    {
      source: "/((?!_next/static|_next/image|icon.svg|favicon.ico).*)",
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
};
