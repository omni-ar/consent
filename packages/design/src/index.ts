/**
 * Security headers and the Content Security Policy for every Consent app
 * (journey.md §21, "not hackable"). One builder, so the apps can't drift.
 *
 * Scripts: only ours, by per-request nonce plus 'strict-dynamic'; no inline
 * script, no eval in production. Styles: our stylesheets by nonce; inline
 * style *attributes* are allowed (style-src-attr) because React renders a few
 * (stamp tilt, spacing), and they can't run code.
 */
export interface CspOptions {
  nonce: string;
  dev: boolean;
  /** Extra origins the page may fetch from (e.g. the customer's data plane). */
  connect?: string[];
  /** Allow Google Analytics (landing page only, after consent). */
  analytics?: boolean;
}

export function contentSecurityPolicy(o: CspOptions): string {
  const ga = o.analytics
    ? ["https://www.googletagmanager.com", "https://*.google-analytics.com"]
    : [];
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      `'nonce-${o.nonce}'`,
      "'strict-dynamic'",
      ...(o.dev ? ["'unsafe-eval'"] : []),
    ],
    "style-src": ["'self'", o.dev ? "'unsafe-inline'" : `'nonce-${o.nonce}'`],
    "style-src-attr": ["'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", ...ga],
    "font-src": ["'self'"],
    "connect-src": [
      "'self'",
      ...(o.connect ?? []),
      ...ga,
      ...(o.dev ? ["ws:"] : []),
    ],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    ...(o.dev ? {} : { "upgrade-insecure-requests": [] }),
  };
  return Object.entries(directives)
    .map(([k, v]) => [k, ...v].join(" "))
    .join("; ");
}

/** Headers every response carries, on top of the CSP. */
export const SECURITY_HEADERS: Record<string, string> = {
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy":
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  "cross-origin-opener-policy": "same-origin",
  "x-frame-options": "DENY",
};

/** A fresh, unguessable nonce per request. */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
