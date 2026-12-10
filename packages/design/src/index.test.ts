import { describe, expect, it } from "vitest";
import { SECURITY_HEADERS, contentSecurityPolicy, newNonce } from "./index";

describe("content security policy", () => {
  const prod = contentSecurityPolicy({ nonce: "abc", dev: false });

  it("allows only nonce'd scripts in production: no inline, no eval", () => {
    expect(prod).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(prod).not.toContain("unsafe-eval");
    expect(prod).not.toMatch(/script-src[^;]*unsafe-inline/);
  });

  it("forbids framing, plugins, foreign forms and base tags", () => {
    for (const d of [
      "frame-ancestors 'none'",
      "object-src 'none'",
      "form-action 'self'",
      "base-uri 'self'",
    ]) {
      expect(prod).toContain(d);
    }
  });

  it("lets the page reach the data plane only when asked, and GA only on request", () => {
    const live = contentSecurityPolicy({
      nonce: "n",
      dev: false,
      connect: ["https://dp.example"],
    });
    expect(live).toContain("connect-src 'self' https://dp.example");
    expect(live).not.toContain("googletagmanager");
    expect(
      contentSecurityPolicy({ nonce: "n", dev: false, analytics: true }),
    ).toContain("https://www.googletagmanager.com");
  });

  it("sets HSTS, nosniff and a deny-all permissions policy", () => {
    expect(SECURITY_HEADERS["strict-transport-security"]).toMatch(
      /max-age=63072000/,
    );
    expect(SECURITY_HEADERS["x-content-type-options"]).toBe("nosniff");
    expect(SECURITY_HEADERS["permissions-policy"]).toContain("camera=()");
  });

  it("makes a new nonce every time", () => {
    expect(newNonce()).not.toBe(newNonce());
    expect(newNonce()).toMatch(/^[A-Za-z0-9+/]{22}==$/);
  });
});
