import { createApi, makeDeps, ev } from "@consent/data-plane/testing";
import { signPayload } from "@consent/webhooks";
import { describe, expect, it } from "vitest";
import { ConsentApiError, ConsentServer } from "./server";

/** The SDK against the real data-plane router, in memory (no network). */
async function wire() {
  const k = await makeDeps();
  const api = createApi(k.deps);
  const fetchViaRouter = (async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const res = await api.handle(
      ev(
        init?.method ?? "GET",
        u.pathname,
        init?.body as string | undefined,
        (init?.headers ?? {}) as Record<string, string>,
      ),
    );
    return new Response(res.body as string, { status: res.statusCode ?? 200 });
  }) as typeof fetch;
  const sdk = new ConsentServer({
    apiUrl: "https://dp.example",
    ingestSecret: "ingest-secret",
    fetch: fetchViaRouter,
    now: () => new Date(k.nowSeconds() * 1000),
  });
  return { k, sdk };
}

describe("ConsentServer", () => {
  it("records consent and reads it back", async () => {
    const { sdk } = await wire();
    const { principalId, event } = await sdk.record(
      "asha@example.test",
      "analytics",
      "grant",
    );
    expect(event.principalId).toBe(principalId);
    expect((await sdk.status("asha@example.test")).consent.analytics).toBe(
      true,
    );
  });

  it("surfaces data-plane errors as ConsentApiError", async () => {
    const { sdk } = await wire();
    await expect(
      sdk.record("asha@example.test", "selling-data", "grant"),
    ).rejects.toMatchObject({
      status: 400,
      code: "unknown_purpose",
    });
  });

  it("verifies webhooks, flags retried deliveries, and refuses forgeries", async () => {
    const { sdk, k } = await wire();
    const hook = {
      type: "rights.request.created",
      deliveryId: "RQ-2612-0001:ehr:first",
      requestId: "RQ-2612-0001",
      requestType: "erasure",
      tenantId: "nimbus-care",
      principalId: "p_abc",
      handlerId: "ehr",
      deadlineAt: "2027-01-09T18:30:00.000Z",
      callbackUrl: "https://dp.example/v1/evidence",
      reminder: false,
    };
    const raw = JSON.stringify(hook);
    const h = sdk.handler({ secrets: ["whsec_ehr"] });
    const header = signPayload("whsec_ehr", raw, k.nowSeconds());
    expect(h.verify(raw, header).duplicate).toBe(false);
    expect(h.verify(raw, header).duplicate).toBe(true);
    expect(() =>
      h.verify(raw, signPayload("guess", raw, k.nowSeconds())),
    ).toThrow(ConsentApiError);
  });

  it("only sends evidence to the configured data plane", async () => {
    const { sdk } = await wire();
    await expect(
      sdk.submitEvidence(
        {
          callbackUrl: "https://attacker.example/v1/evidence",
          requestId: "RQ-1",
          handlerId: "ehr",
        },
        "whsec_ehr",
        { erased: [], retained: [] },
      ),
    ).rejects.toMatchObject({ code: "callback_not_data_plane" });
  });
});
