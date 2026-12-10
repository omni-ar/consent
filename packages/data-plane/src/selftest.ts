import {
  Heartbeat,
  PingEvent,
  type CheckName,
  type CheckResult,
} from "@consent/contracts";
import { clockState } from "@consent/legal-clock";
import { SIGNATURE_HEADER, signPayload } from "@consent/webhooks";
import type { TaskDeps } from "./tasks";

/**
 * The hourly self-test (journey.md §7 "hostile-environment design"). Proves,
 * end to end, that this data plane can still do its job in the customer's
 * account, then records the result and sends a heartbeat to the control
 * plane. A check that fails reports a short, PII-free reason (an AWS error
 * name such as AccessDeniedException), which is what turns the vital-signs
 * monitor red when someone breaks the IAM role.
 *
 * The synthetic consent write goes to a reserved principal, never a person,
 * and a new one each day, so no self-test chain grows past 24 entries.
 */
export function selfTestPrincipal(now: Date): string {
  return `p_selftest_${now.toISOString().slice(0, 10).replace(/-/g, "")}`;
}

async function timed(
  name: CheckName,
  fn: () => Promise<void>,
): Promise<CheckResult> {
  const start = Date.now();
  try {
    await fn();
    return { name, ok: true, ms: Date.now() - start };
  } catch (e) {
    const detail = (e instanceof Error ? e.name : "Error").slice(0, 200);
    return { name, ok: false, ms: Date.now() - start, detail };
  }
}

export async function runSelfTest(d: TaskDeps): Promise<Heartbeat> {
  const checks: CheckResult[] = [];
  const principal = selfTestPrincipal(d.now());

  checks.push(
    await timed("table", async () => {
      const all = await d.requests.listAll(d.tenantId);
      void all.length;
    }),
  );

  checks.push(
    await timed("ledger-write", async () => {
      await d.ledger.append({
        tenantId: d.tenantId,
        principalId: principal,
        purposeId: d.notice.purposes[0]!.id,
        action: "withdraw",
        noticeVersion: d.notice.version,
      });
    }),
  );

  checks.push(
    await timed("signature", async () => {
      const r = await d.ledger.verify(d.tenantId, principal);
      if (!r.ok) {
        const e = new Error("self-test chain did not verify");
        e.name = "SignatureCheckFailed";
        throw e;
      }
    }),
  );

  checks.push(
    await timed("handlers", async () => {
      const handlers = await d.handlers.list(d.tenantId);
      for (const h of handlers) {
        const [secret] = await d.handlers.secrets(d.tenantId, h.handlerId);
        if (!secret)
          throw Object.assign(new Error(h.handlerId), {
            name: "MissingHandlerSecret",
          });
        const body = JSON.stringify(
          PingEvent.parse({
            type: "consent.ping",
            deliveryId: `ping:${h.handlerId}:${d.now().toISOString()}`,
            tenantId: d.tenantId,
            handlerId: h.handlerId,
          }),
        );
        const res = await d.fetch(h.url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            [SIGNATURE_HEADER]: signPayload(
              secret,
              body,
              Math.floor(d.now().getTime() / 1000),
            ),
          },
          body,
          signal: AbortSignal.timeout(5_000),
          redirect: "error",
        });
        if (!res.ok) {
          throw Object.assign(new Error(`${h.handlerId}: HTTP ${res.status}`), {
            name: `HandlerUnreachable:${h.handlerId}`,
          });
        }
      }
    }),
  );

  // Counts and nearest deadlines only: nothing that identifies anyone.
  const now = d.now();
  let open = 0;
  let closed = 0;
  let overdue = 0;
  const upcoming: { requestId: string; deadlineAt: string }[] = [];
  try {
    for (const r of await d.requests.listAll(d.tenantId)) {
      const isClosed = r.stages.some((s) => s.stage === "closed");
      const c = clockState(
        {
          receivedAt: r.receivedAt,
          periodDays: r.periodDays,
          legalDaySeconds: r.legalDaySeconds,
        },
        now,
      );
      if (isClosed) closed++;
      else {
        open++;
        if (c.overdue) overdue++;
        upcoming.push({ requestId: r.requestId, deadlineAt: c.deadlineAt });
      }
    }
  } catch {
    // The table check above already reports this.
  }

  const heartbeat = Heartbeat.parse({
    tenantId: d.tenantId,
    version: d.version,
    at: now.toISOString(),
    checks,
    requests: { open, closed, overdue },
    nearestDeadlines: upcoming
      .sort((a, b) => a.deadlineAt.localeCompare(b.deadlineAt))
      .slice(0, 5),
  });

  // Keep our own history even if the control plane is unreachable.
  await d.health.put(heartbeat).catch(() => {});
  if (d.controlPlaneUrl && d.secrets.heartbeatSecret) {
    const body = JSON.stringify(heartbeat);
    await d
      .fetch(`${d.controlPlaneUrl.replace(/\/$/, "")}/api/heartbeat`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          [SIGNATURE_HEADER]: signPayload(
            d.secrets.heartbeatSecret,
            body,
            Math.floor(now.getTime() / 1000),
          ),
        },
        body,
        signal: AbortSignal.timeout(5_000),
      })
      .catch(() => {
        // Outbound only, best effort: a missing heartbeat is itself the signal.
      });
  }
  return heartbeat;
}
