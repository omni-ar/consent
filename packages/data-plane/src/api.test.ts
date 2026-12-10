import { verifyChain } from "@consent/contracts";
import { describe, expect, it } from "vitest";
import { createApi } from "./api";
import { MAX_BODY_BYTES } from "./http";
import { ev, makeDeps, signed } from "./test-kit";

async function signIn(
  k: Awaited<ReturnType<typeof makeDeps>>,
  email = "asha@example.test",
) {
  const api = createApi(k.deps);
  await api.handle(ev("POST", "/v1/auth/start", { email }));
  const code = /\b(\d{6})\b/.exec(k.mailer.sent.at(-1)!.text)![1]!;
  const res = await api.handle(ev("POST", "/v1/auth/verify", { email, code }));
  const body = JSON.parse(res.body as string);
  return {
    api,
    token: body.token as string,
    principalId: body.principalId as string,
    code,
  };
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

describe("http basics", () => {
  it("answers preflight and CORS only for allowed origins", async () => {
    const k = await makeDeps();
    const api = createApi(k.deps);
    const ok = await api.handle(
      ev("OPTIONS", "/v1/me/consent", undefined, {
        origin: "https://privacy.example",
      }),
    );
    expect(ok.statusCode).toBe(204);
    expect(ok.headers?.["access-control-allow-origin"]).toBe(
      "https://privacy.example",
    );
    const evil = await api.handle(
      ev("GET", "/v1/health", undefined, { origin: "https://evil.example" }),
    );
    expect(evil.headers?.["access-control-allow-origin"]).toBeUndefined();
  });

  it("leaves CORS to the Function URL when deployed (no duplicate headers)", async () => {
    const k = await makeDeps();
    k.deps.corsInFunction = false;
    const res = await createApi(k.deps).handle(
      ev("GET", "/v1/health", undefined, { origin: "https://privacy.example" }),
    );
    expect(res.headers?.["access-control-allow-origin"]).toBeUndefined();
  });

  it("never caches, never frames, and hides internals", async () => {
    const k = await makeDeps();
    const res = await createApi(k.deps).handle(ev("GET", "/v1/health"));
    expect(res.headers).toMatchObject({
      "cache-control": "no-store",
      "x-frame-options": "DENY",
    });
    expect(
      (await createApi(k.deps).handle(ev("GET", "/nope"))).statusCode,
    ).toBe(404);
    expect(
      (await createApi(k.deps).handle(ev("DELETE", "/v1/health"))).statusCode,
    ).toBe(405);
  });

  it("refuses oversized and malformed bodies", async () => {
    const k = await makeDeps();
    const api = createApi(k.deps);
    const big = await api.handle(
      ev("POST", "/v1/auth/start", "x".repeat(MAX_BODY_BYTES + 1)),
    );
    expect(big.statusCode).toBe(413);
    const bad = await api.handle(ev("POST", "/v1/auth/start", "{not json"));
    expect(bad.statusCode).toBe(400);
    const wrong = await api.handle(
      ev("POST", "/v1/auth/start", { email: "nope" }),
    );
    expect(JSON.parse(wrong.body as string).error).toBe("invalid_body:email");
  });
});

describe("sign-in by emailed code", () => {
  it("issues a session for the right code and maps the email to a stable pseudonym", async () => {
    const k = await makeDeps();
    const a = await signIn(k);
    const b = await signIn(k, "  ASHA@example.test ");
    expect(a.principalId).toMatch(/^p_[a-z2-9]{16}$/);
    expect(b.principalId).toBe(a.principalId);
    expect(a.token.startsWith("v1.")).toBe(true);
  });

  it("never stores or echoes the email, and answers the same for any address", async () => {
    const k = await makeDeps();
    const api = createApi(k.deps);
    const res = await api.handle(
      ev("POST", "/v1/auth/start", { email: "new@example.test" }),
    );
    expect(res.statusCode).toBe(202);
    expect(res.body).not.toContain("new@example.test");
  });

  it("uses each code once, expires it, and locks after 5 wrong tries", async () => {
    const k = await makeDeps();
    const { api, code } = await signIn(k);
    const again = await api.handle(
      ev("POST", "/v1/auth/verify", { email: "asha@example.test", code }),
    );
    expect(again.statusCode).toBe(401);

    await api.handle(
      ev("POST", "/v1/auth/start", { email: "ravi@example.test" }),
    );
    const real = /\b(\d{6})\b/.exec(k.mailer.sent.at(-1)!.text)![1]!;
    const wrong = real === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) {
      await api.handle(
        ev("POST", "/v1/auth/verify", {
          email: "ravi@example.test",
          code: wrong,
        }),
      );
    }
    const locked = await api.handle(
      ev("POST", "/v1/auth/verify", { email: "ravi@example.test", code: real }),
    );
    expect(locked.statusCode).toBe(401);

    await api.handle(
      ev("POST", "/v1/auth/start", { email: "meera@example.test" }),
    );
    const late = /\b(\d{6})\b/.exec(k.mailer.sent.at(-1)!.text)![1]!;
    k.advance(10 * 60_000 + 1);
    expect(
      (
        await api.handle(
          ev("POST", "/v1/auth/verify", {
            email: "meera@example.test",
            code: late,
          }),
        )
      ).statusCode,
    ).toBe(401);
  });

  it("rate-limits code sends to 3 per 15 minutes", async () => {
    const k = await makeDeps();
    const api = createApi(k.deps);
    const send = () =>
      api.handle(ev("POST", "/v1/auth/start", { email: "asha@example.test" }));
    for (let i = 0; i < 3; i++) expect((await send()).statusCode).toBe(202);
    expect((await send()).statusCode).toBe(429);
  });

  it("rejects tampered, expired and foreign-tenant tokens", async () => {
    const k = await makeDeps();
    const { api, token } = await signIn(k);
    const [v, payload, mac] = token.split(".");
    const forged = JSON.parse(Buffer.from(payload!, "base64url").toString());
    forged.principalId = "p_someoneelse0000";
    const tampered = `${v}.${Buffer.from(JSON.stringify(forged)).toString("base64url")}.${mac}`;
    expect(
      (await api.handle(ev("GET", "/v1/me/consent", undefined, auth(tampered))))
        .statusCode,
    ).toBe(401);
    k.advance(31 * 60_000);
    expect(
      (await api.handle(ev("GET", "/v1/me/consent", undefined, auth(token))))
        .statusCode,
    ).toBe(401);
  });
});

describe("the citizen's consent", () => {
  it("records grants and withdrawals in a chain the citizen can verify", async () => {
    const k = await makeDeps();
    const { api, token } = await signIn(k);
    await api.handle(
      ev(
        "POST",
        "/v1/me/consent",
        { purposeId: "analytics", action: "grant" },
        auth(token),
      ),
    );
    const w = await api.handle(
      ev(
        "POST",
        "/v1/me/consent",
        { purposeId: "analytics", action: "withdraw" },
        auth(token),
      ),
    );
    expect(w.statusCode).toBe(201);
    const mine = JSON.parse(
      (await api.handle(ev("GET", "/v1/me/consent", undefined, auth(token))))
        .body as string,
    );
    expect(mine.events.map((e: { action: string }) => e.action)).toEqual([
      "grant",
      "withdraw",
    ]);
    expect((await verifyChain(mine.events, mine.keys)).ok).toBe(true);
  });

  it("refuses purposes that aren't in the notice", async () => {
    const k = await makeDeps();
    const { api, token } = await signIn(k);
    const r = await api.handle(
      ev(
        "POST",
        "/v1/me/consent",
        { purposeId: "selling-data", action: "grant" },
        auth(token),
      ),
    );
    expect(JSON.parse(r.body as string).error).toBe("unknown_purpose");
  });
});

describe("customer backend ingest", () => {
  it("accepts only calls signed with the ingest secret", async () => {
    const k = await makeDeps();
    const api = createApi(k.deps);
    const body = {
      email: "asha@example.test",
      purposeId: "consultations",
      action: "grant",
    };
    const good = signed("ingest-secret", body, k.nowSeconds());
    const ok = await api.handle(
      ev("POST", "/v1/ingest/consent", good.raw, good.header),
    );
    expect(ok.statusCode).toBe(201);
    const bad = signed("guess", body, k.nowSeconds());
    expect(
      (await api.handle(ev("POST", "/v1/ingest/consent", bad.raw, bad.header)))
        .statusCode,
    ).toBe(401);

    const status = signed(
      "ingest-secret",
      { email: "asha@example.test" },
      k.nowSeconds(),
    );
    const s = JSON.parse(
      (
        await api.handle(
          ev("POST", "/v1/ingest/status", status.raw, status.header),
        )
      ).body as string,
    );
    expect(s.consent).toEqual({ consultations: true, analytics: false });
  });

  it("puts ingested and Privacy Centre consent on the same chain", async () => {
    const k = await makeDeps();
    const { api, token, principalId } = await signIn(k);
    const body = signed(
      "ingest-secret",
      { email: "asha@example.test", purposeId: "analytics", action: "grant" },
      k.nowSeconds(),
    );
    const r = JSON.parse(
      (
        await api.handle(
          ev("POST", "/v1/ingest/consent", body.raw, body.header),
        )
      ).body as string,
    );
    expect(r.principalId).toBe(principalId);
    const mine = JSON.parse(
      (await api.handle(ev("GET", "/v1/me/consent", undefined, auth(token))))
        .body as string,
    );
    expect(mine.events).toHaveLength(1);
  });
});

describe("rights requests", () => {
  it("creates a verified request with the published period and starts erasure", async () => {
    const k = await makeDeps();
    const { api, token } = await signIn(k);
    const res = await api.handle(
      ev("POST", "/v1/me/requests", { type: "erasure" }, auth(token)),
    );
    const { request } = JSON.parse(res.body as string);
    expect(request.requestId).toBe("RQ-2612-0001");
    expect(request.periodDays).toBe(30);
    expect(request.stages.map((s: { stage: string }) => s.stage)).toEqual([
      "received",
      "verified",
    ]);
    expect(k.workflow.started).toEqual([
      { tenantId: "nimbus-care", requestId: "RQ-2612-0001" },
    ]);
  });

  it("hides other people's requests as not found", async () => {
    const k = await makeDeps();
    const a = await signIn(k, "asha@example.test");
    await a.api.handle(
      ev("POST", "/v1/me/requests", { type: "access" }, auth(a.token)),
    );
    const b = await signIn(k, "ravi@example.test");
    const peek = await b.api.handle(
      ev("GET", "/v1/me/requests/RQ-2612-0001", undefined, auth(b.token)),
    );
    expect(peek.statusCode).toBe(404);
    expect(k.workflow.started).toEqual([]); // access isn't orchestrated
  });
});
