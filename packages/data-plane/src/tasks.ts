import {
  ErasureReceipt,
  HandlerResult,
  WebhookEvent,
  bytesToBase64Url,
  bytesToHex,
  canonicalJson,
  hexToBytes,
  type RightsRequest,
} from "@consent/contracts";
import { deadlineAt } from "@consent/legal-clock";
import {
  REQUEST_ID_HEADER,
  SIGNATURE_HEADER,
  signPayload,
} from "@consent/webhooks";
import { z } from "zod";
import type { Deps } from "./ports";

/**
 * The erasure workflow's tasks, one Lambda with an `action` switch (fewer
 * functions, same free tier). Step Functions holds the order and the waits
 * (definition.ts); these functions hold the logic, each safe to retry.
 */

export class WebhookDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebhookDeliveryError";
  }
}

/** Reminder before the deadline, in legal days; the final wait ends 1 legal day before it. */
export const REMIND_DAYS_BEFORE = 3;
export const FINAL_DAYS_BEFORE = 1;

const Ids = z.object({ tenantId: z.string(), requestId: z.string() });

export const TaskInput = z.discriminatedUnion("action", [
  Ids.extend({ action: z.literal("resolve") }),
  Ids.extend({
    action: z.literal("deliver"),
    taskToken: z.string().min(1),
    handlerId: z.string(),
    reminder: z.boolean(),
  }),
  Ids.extend({ action: z.literal("escalate"), handlerId: z.string() }),
  Ids.extend({ action: z.literal("noEvidence"), handlerId: z.string() }),
  Ids.extend({ action: z.literal("compile"), results: z.array(HandlerResult) }),
  Ids.extend({ action: z.literal("close") }),
]);
export type TaskInput = z.infer<typeof TaskInput>;

async function load(
  d: Deps,
  tenantId: string,
  requestId: string,
): Promise<RightsRequest> {
  const r = await d.requests.get(tenantId, requestId);
  if (!r) throw new Error(`request ${requestId} not found`);
  return r;
}

export interface TaskDeps extends Deps {
  /** Where escalations go (the customer's operator). */
  operatorEmail: string;
  /** Outbound HTTP for webhooks (injected for tests). */
  fetch: typeof fetch;
}

export async function runTask(d: TaskDeps, raw: unknown): Promise<unknown> {
  const input = TaskInput.parse(raw);
  const r = await load(d, input.tenantId, input.requestId);
  const L = r.legalDaySeconds;
  const deadline = Date.parse(
    deadlineAt({
      receivedAt: r.receivedAt,
      periodDays: r.periodDays,
      legalDaySeconds: L,
    }),
  );

  switch (input.action) {
    case "resolve": {
      const handlers = await d.handlers.list(d.tenantId);
      const now = d.now().getTime();
      // Step Functions waits need whole seconds; never less than one legal day.
      const until = (ms: number) => Math.max(L, Math.floor((ms - now) / 1000));
      const reminderSeconds = until(deadline - REMIND_DAYS_BEFORE * L * 1000);
      const finalSeconds = Math.max(
        L,
        until(deadline - FINAL_DAYS_BEFORE * L * 1000) - reminderSeconds,
      );
      return {
        handlers: handlers.map((h) => ({
          handlerId: h.handlerId,
          reminderSeconds,
          finalSeconds,
        })),
      };
    }

    case "deliver": {
      const handler = (await d.handlers.list(d.tenantId)).find(
        (h) => h.handlerId === input.handlerId,
      );
      if (!handler)
        throw new Error(`handler ${input.handlerId} not registered`);
      // Store the token before calling out, so even an instant callback finds it.
      await d.requests.putTaskToken(
        d.tenantId,
        r.requestId,
        handler.handlerId,
        input.taskToken,
      );
      const event = WebhookEvent.parse({
        type: "rights.request.created",
        deliveryId: `${r.requestId}:${handler.handlerId}:${input.reminder ? "reminder" : "first"}`,
        requestId: r.requestId,
        requestType: r.type,
        tenantId: r.tenantId,
        principalId: r.principalId,
        handlerId: handler.handlerId,
        deadlineAt: new Date(deadline).toISOString(),
        callbackUrl: `${d.publicUrl.replace(/\/$/, "")}/v1/evidence`,
        reminder: input.reminder,
      });
      const body = JSON.stringify(event);
      const [secret] = await d.handlers.secrets(d.tenantId, handler.handlerId);
      if (!secret)
        throw new Error(`no secret for handler ${handler.handlerId}`);
      let res: Response;
      try {
        res = await d.fetch(handler.url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            [SIGNATURE_HEADER]: signPayload(
              secret,
              body,
              Math.floor(d.now().getTime() / 1000),
            ),
            [REQUEST_ID_HEADER]: r.requestId,
          },
          body,
          signal: AbortSignal.timeout(10_000),
          redirect: "error",
        });
      } catch (e) {
        throw new WebhookDeliveryError(`${handler.handlerId}: ${String(e)}`);
      }
      if (!res.ok)
        throw new WebhookDeliveryError(
          `${handler.handlerId}: HTTP ${res.status}`,
        );
      await d.requests.addStage(d.tenantId, r.requestId, {
        stage: "sent",
        at: d.now().toISOString(),
      });
      return { delivered: true };
    }

    case "escalate": {
      await d.mailer.send(
        d.operatorEmail,
        `Action needed: ${r.requestId} has no evidence from ${input.handlerId}`,
        `Handler "${input.handlerId}" hasn't sent evidence for request ${r.requestId}. ` +
          `A reminder has been sent. The legal deadline is ${new Date(deadline).toISOString()}.`,
      );
      return { escalated: true };
    }

    case "noEvidence": {
      await d.mailer.send(
        d.operatorEmail,
        `Overdue: ${r.requestId} closes without evidence from ${input.handlerId}`,
        `Handler "${input.handlerId}" never sent evidence for ${r.requestId}. The receipt will say so.`,
      );
      return HandlerResult.parse({
        handlerId: input.handlerId,
        status: "no-evidence",
      });
    }

    case "compile": {
      const evidence = await d.requests.listEvidence(d.tenantId, r.requestId);
      await d.requests.setOutcome(d.tenantId, r.requestId, {
        erased: evidence.flatMap((e) => e.erased),
        retained: evidence.flatMap((e) => e.retained),
      });
      await d.requests.addStage(d.tenantId, r.requestId, {
        stage: "evidence",
        at: d.now().toISOString(),
      });
      return { results: input.results };
    }

    case "close": {
      const existing = await d.requests.getReceipt(d.tenantId, r.requestId);
      if (existing) return { receipt: existing }; // retry-safe
      const evidence = await d.requests.listEvidence(d.tenantId, r.requestId);
      const handlers = await d.handlers.list(d.tenantId);
      const closedAt = d.now().toISOString();
      const unsigned = {
        tenantId: r.tenantId,
        principalId: r.principalId,
        requestId: r.requestId,
        receivedAt: r.receivedAt,
        closedAt,
        deadlineAt: new Date(deadline).toISOString(),
        handlers: handlers.map((h) => ({
          handlerId: h.handlerId,
          status: evidence.some((e) => e.handlerId === h.handlerId)
            ? "evidence"
            : "no-evidence",
        })),
        erased: evidence.flatMap((e) => e.erased),
        retained: evidence.flatMap((e) => e.retained),
      };
      const digest = bytesToHex(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(canonicalJson(unsigned)),
          ),
        ),
      );
      const sig = bytesToBase64Url(await d.signer.sign(hexToBytes(digest)));
      const receipt = ErasureReceipt.parse({
        ...unsigned,
        digest,
        keyId: d.signer.keyId,
        sig,
      });
      await d.requests.putReceipt(d.tenantId, r.requestId, receipt);
      await d.requests.addStage(d.tenantId, r.requestId, {
        stage: "closed",
        at: closedAt,
      });
      return { receipt };
    }
  }
}
