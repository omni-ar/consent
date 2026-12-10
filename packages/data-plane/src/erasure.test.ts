import {
  ErasureReceipt,
  base64UrlToBytes,
  canonicalJson,
  hexToBytes,
} from "@consent/contracts";
import { verifyPayload } from "@consent/webhooks";
import { describe, expect, it } from "vitest";
import { createApi } from "./api";
import { erasureDefinition } from "./definition";
import { runTask, WebhookDeliveryError } from "./tasks";
import { HANDLER_SECRETS, ev, makeDeps, signed } from "./test-kit";

const DAY = 86_400_000;

async function startErasure() {
  const k = await makeDeps();
  const api = createApi(k.deps);
  await api.handle(
    ev("POST", "/v1/auth/start", { email: "asha@example.test" }),
  );
  const code = /\b(\d{6})\b/.exec(k.mailer.sent.at(-1)!.text)![1]!;
  const { token } = JSON.parse(
    (
      await api.handle(
        ev("POST", "/v1/auth/verify", { email: "asha@example.test", code }),
      )
    ).body as string,
  );
  const { request } = JSON.parse(
    (
      await api.handle(
        ev(
          "POST",
          "/v1/me/requests",
          { type: "erasure" },
          { authorization: `Bearer ${token}` },
        ),
      )
    ).body as string,
  );
  return { k, api, token, request };
}

describe("workflow tasks", () => {
  it("resolve: one item per handler, waiting until 3 legal days before the deadline", async () => {
    const { k, request } = await startErasure();
    const out = (await runTask(k.deps, {
      action: "resolve",
      tenantId: "nimbus-care",
      requestId: request.requestId,
    })) as {
      handlers: {
        handlerId: string;
        reminderSeconds: number;
        finalSeconds: number;
      }[];
    };
    expect(out.handlers.map((h) => h.handlerId)).toEqual(["accounts", "ehr"]);
    // Received 10 Dec 10:30 IST: deadline end of 9 Jan IST; reminder 3 days before.
    const h = out.handlers[0]!;
    expect(Math.round(h.reminderSeconds / 86_400)).toBe(28);
    expect(Math.round(h.finalSeconds / 86_400)).toBe(2);
  });

  it("deliver: sends a correctly signed webhook and keeps the task token", async () => {
    const { k, request } = await startErasure();
    const calls: { url: string; init: RequestInit }[] = [];
    k.deps.fetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(null, { status: 202 });
    }) as typeof fetch;
    await runTask(k.deps, {
      action: "deliver",
      taskToken: "tok-accounts",
      tenantId: "nimbus-care",
      requestId: request.requestId,
      handlerId: "accounts",
      reminder: false,
    });
    const { url, init } = calls[0]!;
    const headers = init.headers as Record<string, string>;
    expect(url).toBe("https://clinic.example/hooks/accounts");
    expect(init.redirect).toBe("error");
    expect(
      verifyPayload(
        HANDLER_SECRETS.accounts,
        init.body as string,
        headers["consent-signature"],
        { nowSeconds: k.nowSeconds() },
      ).ok,
    ).toBe(true);
    expect(JSON.parse(init.body as string)).toMatchObject({
      callbackUrl: "https://dp.example/v1/evidence",
      reminder: false,
    });
    expect(
      (await k.requests.get("nimbus-care", request.requestId))!.stages.map(
        (s) => s.stage,
      ),
    ).toContain("sent");
  });

  it("deliver: a failing handler raises WebhookDeliveryError (Step Functions retries it)", async () => {
    const { k, request } = await startErasure();
    k.deps.fetch = (async () =>
      new Response(null, { status: 503 })) as typeof fetch;
    await expect(
      runTask(k.deps, {
        action: "deliver",
        taskToken: "t",
        tenantId: "nimbus-care",
        requestId: request.requestId,
        handlerId: "ehr",
        reminder: false,
      }),
    ).rejects.toBeInstanceOf(WebhookDeliveryError);
  });

  it("escalate: emails the operator", async () => {
    const { k, request } = await startErasure();
    await runTask(k.deps, {
      action: "escalate",
      tenantId: "nimbus-care",
      requestId: request.requestId,
      handlerId: "ehr",
    });
    expect(k.mailer.sent.at(-1)).toMatchObject({
      to: "dpo@nimbus-care.example",
    });
  });
});

describe("evidence callback", () => {
  it("accepts signed evidence once, releases the workflow, and is idempotent", async () => {
    const { k, api, request } = await startErasure();
    await k.requests.putTaskToken(
      "nimbus-care",
      request.requestId,
      "accounts",
      "tok-accounts",
    );
    const body = {
      requestId: request.requestId,
      handlerId: "accounts",
      erased: [
        {
          label: { en: "Account", hi: "खाता" },
          handlerId: "accounts",
          erasedAt: new Date().toISOString(),
        },
      ],
      retained: [],
    };
    const s = signed("whsec_accounts", body, k.nowSeconds());
    const first = await api.handle(ev("POST", "/v1/evidence", s.raw, s.header));
    expect(first.statusCode).toBe(202);
    expect(k.workflow.succeeded).toEqual([
      {
        taskToken: "tok-accounts",
        output: { handlerId: "accounts", status: "evidence" },
      },
    ]);
    const again = await api.handle(ev("POST", "/v1/evidence", s.raw, s.header));
    expect(JSON.parse(again.body as string)).toEqual({
      accepted: true,
      duplicate: true,
    });
    expect(k.workflow.succeeded).toHaveLength(1);
  });

  it("refuses evidence signed with another handler's secret", async () => {
    const { k, api, request } = await startErasure();
    const body = {
      requestId: request.requestId,
      handlerId: "ehr",
      erased: [],
      retained: [],
    };
    const s = signed("whsec_accounts", body, k.nowSeconds());
    expect(
      (await api.handle(ev("POST", "/v1/evidence", s.raw, s.header)))
        .statusCode,
    ).toBe(401);
  });

  it("puts the token back if releasing the workflow fails, so a retry can finish", async () => {
    const { k, api, request } = await startErasure();
    await k.requests.putTaskToken(
      "nimbus-care",
      request.requestId,
      "ehr",
      "tok-ehr",
    );
    k.deps.workflow.succeed = async () => {
      throw new Error("throttled");
    };
    const s = signed(
      "whsec_ehr",
      {
        requestId: request.requestId,
        handlerId: "ehr",
        erased: [],
        retained: [],
      },
      k.nowSeconds(),
    );
    expect(
      (await api.handle(ev("POST", "/v1/evidence", s.raw, s.header)))
        .statusCode,
    ).toBe(500);
    expect(
      await k.requests.takeTaskToken("nimbus-care", request.requestId, "ehr"),
    ).toBe("tok-ehr");
  });
});

describe("a whole partial erasure, in memory", () => {
  it("ends with a signed receipt itemising erased and kept data", async () => {
    const { k, api, request } = await startErasure();
    const id = request.requestId;
    const T = "nimbus-care";
    // The handlers answer their webhooks by posting evidence back, signed.
    k.deps.fetch = (async (_url: string, init: RequestInit) => {
      const hook = JSON.parse(init.body as string);
      const evidence =
        hook.handlerId === "accounts"
          ? {
              erased: [
                {
                  label: { en: "Account and profile", hi: "खाता" },
                  handlerId: "accounts",
                  erasedAt: new Date(k.nowSeconds() * 1000).toISOString(),
                },
              ],
              retained: [],
            }
          : {
              erased: [],
              retained: [
                {
                  label: { en: "Consultation notes", hi: "नोट्स" },
                  handlerId: "ehr",
                  basis: { en: "Medical records rules", hi: "नियम" },
                  eraseBy: "2029-10-14",
                },
              ],
            };
      queueMicrotask(async () => {
        const s = signed(
          `whsec_${hook.handlerId}`,
          { requestId: hook.requestId, handlerId: hook.handlerId, ...evidence },
          k.nowSeconds(),
        );
        await api.handle(ev("POST", "/v1/evidence", s.raw, s.header));
      });
      return new Response(null, { status: 202 });
    }) as typeof fetch;

    const { handlers } = (await runTask(k.deps, {
      action: "resolve",
      tenantId: T,
      requestId: id,
    })) as { handlers: { handlerId: string }[] };
    for (const h of handlers) {
      await runTask(k.deps, {
        action: "deliver",
        taskToken: `tok-${h.handlerId}`,
        tenantId: T,
        requestId: id,
        handlerId: h.handlerId,
        reminder: false,
      });
    }
    await new Promise((r) => setTimeout(r, 20));
    expect(k.workflow.succeeded.map((s) => s.taskToken).sort()).toEqual([
      "tok-accounts",
      "tok-ehr",
    ]);

    k.advance(2 * DAY);
    await runTask(k.deps, {
      action: "compile",
      tenantId: T,
      requestId: id,
      results: k.workflow.succeeded.map((s) => s.output as never),
    });
    const { receipt } = (await runTask(k.deps, {
      action: "close",
      tenantId: T,
      requestId: id,
    })) as { receipt: ErasureReceipt };

    expect(receipt.erased).toHaveLength(1);
    expect(receipt.retained[0]?.eraseBy).toBe("2029-10-14");
    expect(receipt.handlers).toEqual([
      { handlerId: "accounts", status: "evidence" },
      { handlerId: "ehr", status: "evidence" },
    ]);
    // Anyone with the public key can check the receipt.
    const { digest, sig } = receipt;
    const unsigned: Record<string, unknown> = { ...receipt };
    for (const k of ["digest", "keyId", "sig"]) delete unsigned[k];
    const recomputed = Buffer.from(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(canonicalJson(unsigned)),
      ),
    ).toString("hex");
    expect(recomputed).toBe(digest);
    const key = await crypto.subtle.importKey(
      "spki",
      await k.signer.publicKey(),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    expect(
      await crypto.subtle.verify(
        { name: "Ed25519" },
        key,
        base64UrlToBytes(sig),
        hexToBytes(digest),
      ),
    ).toBe(true);

    const done = await k.requests.get(T, id);
    expect(done!.stages.map((s) => s.stage)).toEqual([
      "received",
      "verified",
      "sent",
      "evidence",
      "closed",
    ]);
    // Closing twice is safe (Step Functions may retry): same receipt.
    const again = (await runTask(k.deps, {
      action: "close",
      tenantId: T,
      requestId: id,
    })) as { receipt: ErasureReceipt };
    expect(again.receipt.sig).toBe(receipt.sig);
  });
});

describe("state machine definition", () => {
  const def = erasureDefinition(
    "arn:aws:lambda:ap-south-1:000000000000:function:tasks",
  ) as {
    StartAt: string;
    States: Record<string, Record<string, unknown>>;
  };

  function allStates(
    states: Record<string, Record<string, unknown>>,
  ): [string, Record<string, unknown>][] {
    return Object.entries(states).flatMap(([name, s]) => {
      const inner = (
        s.ItemProcessor as
          { States?: Record<string, Record<string, unknown>> } | undefined
      )?.States;
      return [
        [name, s] as [string, Record<string, unknown>],
        ...(inner ? allStates(inner) : []),
      ];
    });
  }

  it("waits for evidence with task tokens and timeouts from the legal clock", () => {
    const flat = Object.fromEntries(allStates(def.States));
    for (const name of ["Deliver", "Remind"]) {
      expect(flat[name]!.Resource).toBe(
        "arn:aws:states:::lambda:invoke.waitForTaskToken",
      );
      expect(flat[name]!.TimeoutSecondsPath).toMatch(
        /^\$\.handler\.(reminderSeconds|finalSeconds)$/,
      );
    }
  });

  it("every transition points at a state that exists, and every path ends", () => {
    const check = (
      states: Record<string, Record<string, unknown>>,
      start: string,
    ) => {
      expect(states[start]).toBeDefined();
      for (const [, s] of Object.entries(states)) {
        if (s.Next) expect(states[s.Next as string]).toBeDefined();
        for (const c of (s.Catch as { Next: string }[] | undefined) ?? [])
          expect(states[c.Next]).toBeDefined();
        expect(Boolean(s.Next) || s.End === true).toBe(true);
      }
    };
    check(def.States, def.StartAt);
    const proc = def.States.FanOut!.ItemProcessor as {
      StartAt: string;
      States: Record<string, Record<string, unknown>>;
    };
    check(proc.States, proc.StartAt);
  });
});
