import {
  ConsentEvent,
  EvidenceSubmission,
  Notice,
  PingEvent,
  WebhookEvent,
  type ConsentAction,
} from "@consent/contracts";
import {
  IdempotencyCache,
  SIGNATURE_HEADER,
  signPayload,
  verifyPayload,
} from "@consent/webhooks";

/**
 * The Node server SDK, for the customer's own backend (journey.md §6.1).
 * It runs in the customer's infrastructure, next to their data plane:
 *
 *   const consent = new ConsentServer({ apiUrl, ingestSecret });
 *   await consent.record("asha@example.test", "marketing", "grant");
 *
 *   // a handler endpoint:
 *   const hook = consent.handler({ secrets: [handlerSecret] }).verify(rawBody, header);
 *   …erase in your own database…
 *   await consent.submitEvidence(hook, handlerSecret, { erased, retained });
 *
 * Every call to the data plane is signed with the ingest secret; every
 * webhook is verified before it's trusted, and evidence is signed back.
 */

export class ConsentApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`consent api ${status}: ${code}`);
    this.name = "ConsentApiError";
  }
}

export interface ServerOptions {
  /** The data plane's Function URL. */
  apiUrl: string;
  /** From the data plane's secrets bundle (SSM), shared with the customer's backend. */
  ingestSecret: string;
  fetch?: typeof fetch;
  now?: () => Date;
}

export class ConsentServer {
  private readonly base: string;
  private readonly f: typeof fetch;
  private readonly now: () => Date;

  constructor(private readonly opts: ServerOptions) {
    this.base = opts.apiUrl.replace(/\/$/, "");
    this.f = opts.fetch ?? globalThis.fetch;
    this.now = opts.now ?? (() => new Date());
  }

  private async post(
    path: string,
    body: unknown,
    secret = this.opts.ingestSecret,
  ) {
    const raw = JSON.stringify(body);
    const res = await this.f(`${this.base}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [SIGNATURE_HEADER]: signPayload(
          secret,
          raw,
          Math.floor(this.now().getTime() / 1000),
        ),
      },
      body: raw,
      signal: AbortSignal.timeout(30_000),
    });
    const text = await res.text();
    const json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    if (!res.ok)
      throw new ConsentApiError(res.status, String(json.error ?? "error"));
    return json;
  }

  /** The notice currently in force (public). */
  async notice(): Promise<Notice> {
    const res = await this.f(`${this.base}/v1/notice`, {
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new ConsentApiError(res.status, "notice_unavailable");
    return Notice.parse(await res.json());
  }

  /** Records one consent choice for a person, identified by their email. */
  async record(
    email: string,
    purposeId: string,
    action: ConsentAction,
  ): Promise<{ principalId: string; event: ConsentEvent }> {
    const r = await this.post("/v1/ingest/consent", {
      email,
      purposeId,
      action,
    });
    return {
      principalId: String(r.principalId),
      event: ConsentEvent.parse(r.event),
    };
  }

  /** Current consent per purpose, before doing something that needs it. */
  async status(
    email: string,
  ): Promise<{ principalId: string; consent: Record<string, boolean> }> {
    const r = await this.post("/v1/ingest/status", { email });
    return {
      principalId: String(r.principalId),
      consent: r.consent as Record<string, boolean>,
    };
  }

  /** Verifies incoming webhooks for one handler. */
  handler(opts: { secrets: string[]; idempotency?: IdempotencyCache }) {
    const seen = opts.idempotency ?? new IdempotencyCache();
    const now = this.now;
    return {
      /**
       * The webhook if it's genuine and fresh; throws otherwise. `duplicate`
       * is true for a retried delivery the handler has already accepted.
       */
      verify(
        rawBody: string,
        header: string | null | undefined,
      ): (WebhookEvent | PingEvent) & { duplicate: boolean } {
        const v = verifyPayload(opts.secrets, rawBody, header, {
          nowSeconds: Math.floor(now().getTime() / 1000),
        });
        if (!v.ok) throw new ConsentApiError(401, v.reason);
        const raw = JSON.parse(rawBody) as { type?: string };
        // The hourly self-test sends a dry-run ping: reply 200, do no work.
        const event =
          raw.type === "consent.ping"
            ? PingEvent.parse(raw)
            : WebhookEvent.parse(raw);
        return { ...event, duplicate: !seen.firstTime(event.deliveryId) };
      },
    };
  }

  /** Posts evidence back to the data plane, signed with the handler's secret. */
  async submitEvidence(
    hook: Pick<WebhookEvent, "callbackUrl" | "requestId" | "handlerId">,
    handlerSecret: string,
    result: Pick<EvidenceSubmission, "erased" | "retained">,
  ): Promise<void> {
    const body = EvidenceSubmission.parse({
      requestId: hook.requestId,
      handlerId: hook.handlerId,
      ...result,
    });
    // The callback URL comes from a verified webhook, so it is ours; still,
    // only ever send evidence to the configured data plane.
    if (!hook.callbackUrl.startsWith(this.base)) {
      throw new ConsentApiError(400, "callback_not_data_plane");
    }
    const raw = JSON.stringify(body);
    const res = await this.f(hook.callbackUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [SIGNATURE_HEADER]: signPayload(
          handlerSecret,
          raw,
          Math.floor(this.now().getTime() / 1000),
        ),
      },
      body: raw,
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new ConsentApiError(res.status, "evidence_rejected");
  }
}
