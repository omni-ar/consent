import { heartbeatState } from "@consent/contracts";
import { verifyPayload } from "@consent/webhooks";
import { describe, expect, it } from "vitest";
import { createApi } from "./api";
import { runSelfTest, selfTestPrincipal } from "./selftest";
import { ev, makeDeps } from "./test-kit";

async function codeSignIn(
  k: Awaited<ReturnType<typeof makeDeps>>,
  email: string,
  prefix: "/v1/auth" | "/v1/ops/auth",
) {
  const api = createApi(k.deps);
  const before = k.mailer.sent.length;
  await api.handle(ev("POST", `${prefix}/start`, { email }));
  const mail = k.mailer.sent[before];
  if (!mail) return { api, token: null, mailed: false };
  const code = /\b(\d{6})\b/.exec(mail.text)![1]!;
  const res = await api.handle(ev("POST", `${prefix}/verify`, { email, code }));
  return {
    api,
    token: JSON.parse(res.body as string).token as string,
    mailed: true,
  };
}

const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

describe("operator sign-in", () => {
  it("sends codes only to allow-listed operators, answering the same either way", async () => {
    const k = await makeDeps();
    const api = createApi(k.deps);
    const stranger = await api.handle(
      ev("POST", "/v1/ops/auth/start", { email: "someone@example.test" }),
    );
    expect(stranger.statusCode).toBe(202);
    expect(k.mailer.sent).toHaveLength(0);
    const op = await codeSignIn(k, "DPO@nimbus-care.example", "/v1/ops/auth");
    expect(op.mailed).toBe(true);
    expect(op.token).toBeTruthy();
  });

  it("keeps citizen and operator tokens apart", async () => {
    const k = await makeDeps();
    const citizen = await codeSignIn(k, "asha@example.test", "/v1/auth");
    const op = await codeSignIn(k, "dpo@nimbus-care.example", "/v1/ops/auth");
    const api = createApi(k.deps);
    expect(
      (
        await api.handle(
          ev("GET", "/v1/ops/requests", undefined, bearer(citizen.token!)),
        )
      ).statusCode,
    ).toBe(401);
    expect(
      (
        await api.handle(
          ev("GET", "/v1/me/consent", undefined, bearer(op.token!)),
        )
      ).statusCode,
    ).toBe(401);
    expect(
      (
        await api.handle(
          ev("GET", "/v1/ops/requests", undefined, bearer(op.token!)),
        )
      ).statusCode,
    ).toBe(200);
  });

  it("never lets a citizen's code sign them in as an operator", async () => {
    const k = await makeDeps();
    const api = createApi(k.deps);
    // The operator's email asks for a citizen code…
    await api.handle(
      ev("POST", "/v1/auth/start", { email: "dpo@nimbus-care.example" }),
    );
    const code = /\b(\d{6})\b/.exec(k.mailer.sent.at(-1)!.text)![1]!;
    // …which must not open the console.
    const r = await api.handle(
      ev("POST", "/v1/ops/auth/verify", {
        email: "dpo@nimbus-care.example",
        code,
      }),
    );
    expect(r.statusCode).toBe(401);
  });
});

describe("operator case API", () => {
  it("lists every case, opens one, and exports a verifiable audit file", async () => {
    const k = await makeDeps();
    const a = await codeSignIn(k, "asha@example.test", "/v1/auth");
    await a.api.handle(
      ev("POST", "/v1/me/requests", { type: "erasure" }, bearer(a.token!)),
    );
    const b = await codeSignIn(k, "ravi@example.test", "/v1/auth");
    await b.api.handle(
      ev("POST", "/v1/me/requests", { type: "grievance" }, bearer(b.token!)),
    );

    const op = await codeSignIn(k, "dpo@nimbus-care.example", "/v1/ops/auth");
    const api = createApi(k.deps);
    const list = JSON.parse(
      (
        await api.handle(
          ev("GET", "/v1/ops/requests", undefined, bearer(op.token!)),
        )
      ).body as string,
    );
    expect(
      list.requests.map((r: { requestId: string }) => r.requestId).sort(),
    ).toEqual(["RQ-2612-0001", "RQ-2612-0002"]);

    const file = JSON.parse(
      (
        await api.handle(
          ev(
            "GET",
            "/v1/ops/requests/RQ-2612-0001",
            undefined,
            bearer(op.token!),
          ),
        )
      ).body as string,
    );
    expect(file.request.type).toBe("erasure");
    expect(
      file.handlers.map((h: { handlerId: string }) => h.handlerId),
    ).toEqual(["accounts", "ehr"]);

    const exp = JSON.parse(
      (
        await api.handle(
          ev(
            "GET",
            "/v1/ops/requests/RQ-2612-0001/export",
            undefined,
            bearer(op.token!),
          ),
        )
      ).body as string,
    );
    expect(exp.kind).toBe("consent.audit-export");
    expect(Object.keys(exp.ledgerPublicKeys)).toHaveLength(1);
    expect(exp.notLegalAdvice).toBe(true);
    // No emails anywhere in an export.
    expect(JSON.stringify(exp)).not.toMatch(/@example\.test/);
  });
});

describe("self-test and heartbeat", () => {
  it("passes every check, stores history, and signs a PII-free heartbeat", async () => {
    const k = await makeDeps();
    const sent: { url: string; body: string; sig: string }[] = [];
    k.deps.fetch = (async (url: string, init: RequestInit) => {
      if (String(url).endsWith("/api/heartbeat")) {
        sent.push({
          url: String(url),
          body: init.body as string,
          sig: (init.headers as Record<string, string>)["consent-signature"]!,
        });
      }
      return new Response(null, { status: 200 });
    }) as typeof fetch;
    const hb = await runSelfTest(k.deps);
    expect(heartbeatState(hb)).toBe("healthy");
    expect(hb.checks.map((c) => c.name)).toEqual([
      "table",
      "ledger-write",
      "signature",
      "handlers",
    ]);
    expect(await k.deps.health.recent("nimbus-care", 10)).toHaveLength(1);
    expect(sent[0]!.url).toBe("https://control.example/api/heartbeat");
    expect(
      verifyPayload("heartbeat-secret", sent[0]!.body, sent[0]!.sig, {
        nowSeconds: k.nowSeconds(),
      }).ok,
    ).toBe(true);
    expect(sent[0]!.body).not.toMatch(/@|p_[a-z2-9]{16}/);
    expect(selfTestPrincipal(new Date("2026-12-10T05:00:00Z"))).toBe(
      "p_selftest_20261210",
    );
  });

  it("reports a broken permission by its error name, and goes degraded", async () => {
    const k = await makeDeps();
    k.deps.requests.listAll = async () => {
      throw Object.assign(new Error("not authorised"), {
        name: "AccessDeniedException",
      });
    };
    const hb = await runSelfTest(k.deps);
    expect(hb.checks[0]).toMatchObject({
      name: "table",
      ok: false,
      detail: "AccessDeniedException",
    });
    expect(heartbeatState(hb)).toBe("degraded");
  });

  it("flags an unreachable handler", async () => {
    const k = await makeDeps();
    k.deps.fetch = (async () =>
      new Response(null, { status: 503 })) as typeof fetch;
    const hb = await runSelfTest(k.deps);
    expect(hb.checks.find((c) => c.name === "handlers")).toMatchObject({
      ok: false,
      detail: "HandlerUnreachable:accounts",
    });
  });
});
