import {
  ConsentAction,
  EvidenceSubmission,
  RequestType,
  RightsRequest,
} from "@consent/contracts";
import { SIGNATURE_HEADER, verifyPayload } from "@consent/webhooks";
import { z } from "zod";
import { HttpError, Router, bearer, parseBody, type Request } from "./http";
import type { Deps } from "./ports";
import {
  OTP_MAX_ATTEMPTS,
  OTP_MAX_SENDS,
  OTP_SEND_WINDOW_MS,
  OTP_TTL_MS,
  SESSION_TTL_MS,
  emailHash,
  isPlausibleEmail,
  issueSession,
  newOtp,
  normaliseEmail,
  operatorIdFor,
  otpHash,
  principalIdFor,
  readSession,
  sameHex,
  type Session,
} from "./session";

const Email = z.string().max(254).refine(isPlausibleEmail);

/**
 * The data plane's HTTP API (one Lambda Function URL). Three audiences:
 * - citizens (Privacy Centre), with a short session from an email code;
 * - the customer's own backend (ingest), signing each call with its secret;
 * - the customer's handlers (evidence), signing with their handler secret.
 */
export function createApi(d: Deps): Router {
  const router = new Router(d.allowedOrigins, d.corsInFunction ?? true);

  const sessionAs =
    (role: Session["role"]) =>
    (req: Request): Session => {
      const s = readSession(
        d.secrets.sessionKey,
        bearer(req.headers),
        d.tenantId,
        d.now().getTime(),
      );
      // A citizen token never opens the console, and an operator token never
      // reads a citizen's own pages.
      if (!s || s.role !== role) throw new HttpError(401, "unauthorised");
      return s;
    };
  const session = sessionAs("citizen");
  const operator = sessionAs("operator");
  const operators = new Set(
    d.operatorEmails.map((e) => e.trim().toLowerCase()).filter(Boolean),
  );

  const purposeIds = new Set(d.notice.purposes.map((p) => p.id));
  const appendConsent = async (
    principalId: string,
    purposeId: string,
    action: z.infer<typeof ConsentAction>,
  ) => {
    if (!purposeIds.has(purposeId)) throw new HttpError(400, "unknown_purpose");
    return d.ledger.append({
      tenantId: d.tenantId,
      principalId,
      purposeId,
      action,
      noticeVersion: d.notice.version,
    });
  };

  router
    .on("GET", "/v1/health", async () => ({ status: 200, body: { ok: true } }))
    .on("GET", "/v1/notice", async () => ({ status: 200, body: d.notice }))
    .on("GET", "/v1/keys", async () => ({
      status: 200,
      body: {
        algorithm: d.signer.algorithm,
        keys: await d.ledger.publicKeys(),
      },
    }));

  // ---- Citizen sign-in by emailed code -----------------------------------

  const startCode = async (req: Request, forOperator: boolean) => {
    const { email } = parseBody(z.object({ email: Email }), req.rawBody);
    // Operators: only allow-listed emails get a code, but the answer is the
    // same either way, so the endpoint can't be used to find operators.
    if (forOperator && !operators.has(normaliseEmail(email))) {
      return { status: 202, body: { sent: true } };
    }
    return sendCode(email, forOperator);
  };

  const sendCode = async (email: string, forOperator: boolean) => {
    const h = emailHash(d.secrets.emailPepper, scope(forOperator), email);
    const now = d.now().getTime();
    const window = Math.floor(now / OTP_SEND_WINDOW_MS) * OTP_SEND_WINDOW_MS;
    if ((await d.otp.countSend(h, window)) > OTP_MAX_SENDS) {
      throw new HttpError(429, "too_many_codes");
    }
    const code = newOtp();
    await d.otp.put(h, {
      codeHash: otpHash(d.secrets.emailPepper, h, code),
      expiresAt: now + OTP_TTL_MS,
      attempts: 0,
    });
    await d.mailer.send(
      email,
      forOperator
        ? `Your ${d.notice.fiduciary.name} Consent console code`
        : `Your ${d.notice.fiduciary.name} Privacy Centre code`,
      `Your code is ${code}. It works for 10 minutes. If you didn't ask for it, ignore this email.`,
    );
    // Same answer whether or not we've seen this email before.
    return { status: 202, body: { sent: true } };
  };

  const verifyCode = async (req: Request, forOperator: boolean) => {
    const { email, code } = parseBody(
      z.object({ email: Email, code: z.string().regex(/^\d{6}$/) }),
      req.rawBody,
    );
    if (forOperator && !operators.has(normaliseEmail(email))) {
      throw new HttpError(401, "invalid_code");
    }
    const h = emailHash(d.secrets.emailPepper, scope(forOperator), email);
    const rec = await d.otp.get(h);
    const now = d.now().getTime();
    if (!rec || rec.expiresAt <= now || rec.attempts >= OTP_MAX_ATTEMPTS) {
      if (rec) await d.otp.delete(h);
      throw new HttpError(401, "invalid_code");
    }
    if (!sameHex(rec.codeHash, otpHash(d.secrets.emailPepper, h, code))) {
      await d.otp.put(h, { ...rec, attempts: rec.attempts + 1 });
      throw new HttpError(401, "invalid_code");
    }
    await d.otp.delete(h); // single use
    const principalId = forOperator
      ? operatorIdFor(d.secrets.emailPepper, d.tenantId, email)
      : principalIdFor(d.secrets.emailPepper, d.tenantId, email);
    const exp = now + SESSION_TTL_MS;
    return {
      status: 200,
      body: {
        token: issueSession(d.secrets.sessionKey, {
          tenantId: d.tenantId,
          principalId,
          role: forOperator ? "operator" : "citizen",
          exp,
        }),
        principalId,
        expiresAt: new Date(exp).toISOString(),
      },
    };
  };

  /** Codes are scoped, so a citizen code can never sign an operator in. */
  const scope = (forOperator: boolean) =>
    forOperator ? `${d.tenantId}|operator` : d.tenantId;

  router
    .on("POST", "/v1/auth/start", (req) => startCode(req, false))
    .on("POST", "/v1/auth/verify", (req) => verifyCode(req, false))
    .on("POST", "/v1/ops/auth/start", (req) => startCode(req, true))
    .on("POST", "/v1/ops/auth/verify", (req) => verifyCode(req, true));

  // ---- The citizen's own data --------------------------------------------

  router.on("GET", "/v1/me/consent", async (req) => {
    const s = session(req);
    return {
      status: 200,
      body: {
        principalId: s.principalId,
        events: await d.ledger.history(d.tenantId, s.principalId),
        keys: await d.ledger.publicKeys(),
      },
    };
  });

  router.on("POST", "/v1/me/consent", async (req) => {
    const s = session(req);
    const { purposeId, action } = parseBody(
      z.object({ purposeId: z.string().min(1).max(40), action: ConsentAction }),
      req.rawBody,
    );
    return {
      status: 201,
      body: { event: await appendConsent(s.principalId, purposeId, action) },
    };
  });

  router.on("GET", "/v1/me/requests", async (req) => {
    const s = session(req);
    return {
      status: 200,
      body: { requests: await d.requests.listFor(d.tenantId, s.principalId) },
    };
  });

  router.on("GET", "/v1/me/requests/:requestId", async (req) => {
    const s = session(req);
    const r = await d.requests.get(d.tenantId, req.params.requestId!);
    // Someone else's request looks exactly like a missing one.
    if (!r || r.principalId !== s.principalId)
      throw new HttpError(404, "not_found");
    return {
      status: 200,
      body: {
        request: r,
        receipt: await d.requests.getReceipt(d.tenantId, r.requestId),
      },
    };
  });

  router.on("POST", "/v1/me/requests", async (req) => {
    const s = session(req);
    const { type } = parseBody(z.object({ type: RequestType }), req.rawBody);
    const now = d.now();
    const yymm = now.toISOString().slice(2, 4) + now.toISOString().slice(5, 7);
    const at = now.toISOString();
    const request = RightsRequest.parse({
      tenantId: d.tenantId,
      principalId: s.principalId,
      requestId: await d.requests.nextRequestId(d.tenantId, yymm),
      type,
      receivedAt: at,
      periodDays: d.notice.responsePeriods[type],
      legalDaySeconds: d.legalDaySeconds,
      // The session proves control of the email, so identity is verified at intake.
      stages: [
        { stage: "received", at },
        { stage: "verified", at },
      ],
    });
    await d.requests.create(request);
    if (type === "erasure") {
      await d.workflow.startErasure({
        tenantId: d.tenantId,
        requestId: request.requestId,
      });
    }
    return { status: 201, body: { request } };
  });

  // ---- The customer's backend (server SDK) -------------------------------

  const ingest = (req: Request) => {
    const v = verifyPayload(
      d.secrets.ingestSecrets,
      req.rawBody,
      req.headers[SIGNATURE_HEADER],
      {
        nowSeconds: Math.floor(d.now().getTime() / 1000),
      },
    );
    if (!v.ok) throw new HttpError(401, `bad_signature:${v.reason}`);
  };

  router.on("POST", "/v1/ingest/consent", async (req) => {
    ingest(req);
    const { email, purposeId, action } = parseBody(
      z.object({
        email: Email,
        purposeId: z.string().min(1).max(40),
        action: ConsentAction,
      }),
      req.rawBody,
    );
    const principalId = principalIdFor(
      d.secrets.emailPepper,
      d.tenantId,
      email,
    );
    return {
      status: 201,
      body: {
        principalId,
        event: await appendConsent(principalId, purposeId, action),
      },
    };
  });

  router.on("POST", "/v1/ingest/status", async (req) => {
    ingest(req);
    const { email } = parseBody(z.object({ email: Email }), req.rawBody);
    const principalId = principalIdFor(
      d.secrets.emailPepper,
      d.tenantId,
      email,
    );
    const events = await d.ledger.history(d.tenantId, principalId);
    const state: Record<string, boolean> = {};
    for (const p of d.notice.purposes) state[p.id] = false;
    for (const e of events) state[e.purposeId] = e.action === "grant";
    return { status: 200, body: { principalId, consent: state } };
  });

  // ---- A handler's evidence callback -------------------------------------

  router.on("POST", "/v1/evidence", async (req) => {
    // Find the claimed handler first, then require its signature.
    let claimed: unknown;
    try {
      claimed = JSON.parse(req.rawBody);
    } catch {
      throw new HttpError(400, "invalid_json");
    }
    const handlerId =
      typeof claimed === "object" && claimed && "handlerId" in claimed
        ? String((claimed as { handlerId: unknown }).handlerId)
        : "";
    const secrets = handlerId
      ? await d.handlers.secrets(d.tenantId, handlerId)
      : [];
    const v = verifyPayload(
      secrets,
      req.rawBody,
      req.headers[SIGNATURE_HEADER],
      {
        nowSeconds: Math.floor(d.now().getTime() / 1000),
      },
    );
    if (!v.ok) throw new HttpError(401, "bad_signature");

    const ev = parseBody(EvidenceSubmission, req.rawBody);
    const request = await d.requests.get(d.tenantId, ev.requestId);
    if (!request || request.type !== "erasure")
      throw new HttpError(404, "not_found");
    const handlers = await d.handlers.list(d.tenantId);
    if (!handlers.some((h) => h.handlerId === ev.handlerId)) {
      throw new HttpError(404, "not_found");
    }
    // Store the evidence first (idempotent), then release the waiting workflow
    // step. If releasing fails, the token goes back so a retry can finish it.
    await d.requests.putEvidence(d.tenantId, ev, d.now().toISOString());
    const token = await d.requests.takeTaskToken(
      d.tenantId,
      ev.requestId,
      ev.handlerId,
    );
    if (!token) {
      // Already released (a retried callback): acknowledge without redoing work.
      return { status: 200, body: { accepted: true, duplicate: true } };
    }
    try {
      await d.workflow.succeed(token, {
        handlerId: ev.handlerId,
        status: "evidence",
      });
    } catch (e) {
      await d.requests.putTaskToken(
        d.tenantId,
        ev.requestId,
        ev.handlerId,
        token,
      );
      throw e;
    }
    return { status: 202, body: { accepted: true } };
  });

  // ---- The customer's operators (console) --------------------------------

  router.on("GET", "/v1/ops/requests", async (req) => {
    operator(req);
    return {
      status: 200,
      body: { requests: await d.requests.listAll(d.tenantId) },
    };
  });

  const caseFile = async (requestId: string) => {
    const request = await d.requests.get(d.tenantId, requestId);
    if (!request) throw new HttpError(404, "not_found");
    return {
      request,
      evidence: await d.requests.listEvidence(d.tenantId, requestId),
      receipt: await d.requests.getReceipt(d.tenantId, requestId),
      handlers: (await d.handlers.list(d.tenantId)).map((h) => ({
        handlerId: h.handlerId,
        categories: h.categories,
      })),
    };
  };

  router.on("GET", "/v1/ops/requests/:requestId", async (req) => {
    operator(req);
    return { status: 200, body: await caseFile(req.params.requestId!) };
  });

  /** The audit export (journey.md §6.5): everything needed to show compliance, verifiable offline. */
  router.on("GET", "/v1/ops/requests/:requestId/export", async (req) => {
    operator(req);
    const file = await caseFile(req.params.requestId!);
    return {
      status: 200,
      body: {
        kind: "consent.audit-export",
        generatedAt: d.now().toISOString(),
        tenantId: d.tenantId,
        fiduciary: d.notice.fiduciary.name,
        ...file,
        ledgerPublicKeys: await d.ledger.publicKeys(),
        howToVerify:
          "The receipt's digest is SHA-256 of the canonical JSON (keys sorted) of the receipt without digest, keyId and sig; sig is Ed25519 over the digest bytes, checked with ledgerPublicKeys[keyId].",
        notLegalAdvice: true,
      },
    };
  });

  router.on("GET", "/v1/ops/health", async (req) => {
    operator(req);
    return {
      status: 200,
      body: { heartbeats: await d.health.recent(d.tenantId, 72) },
    };
  });

  return router;
}
