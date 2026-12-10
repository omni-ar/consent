import { Heartbeat, heartbeatState } from "@consent/contracts";
import { SIGNATURE_HEADER, verifyPayload } from "@consent/webhooks";
import { heartbeatSecrets } from "../../../lib/control-plane";

/**
 * The control plane's heartbeat receiver (journey.md §7). Data planes call
 * out to us hourly; we never call in. Heartbeats carry no personal data
 * (schema-checked), are signed with the tenant's heartbeat secret, and must
 * be fresh. Kept in memory here; the AWS control-plane stack stores them in
 * its own table and alerts on silence (deploy step).
 */
const latest = new Map<string, Heartbeat[]>();

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 16_384)
    return Response.json({ error: "payload_too_large" }, { status: 413 });
  const v = verifyPayload(
    await heartbeatSecrets(),
    raw,
    req.headers.get(SIGNATURE_HEADER),
  );
  if (!v.ok) return Response.json({ error: "bad_signature" }, { status: 401 });
  const parsed = Heartbeat.safeParse(JSON.parse(raw));
  if (!parsed.success)
    return Response.json({ error: "invalid_heartbeat" }, { status: 400 });
  const h = parsed.data;
  latest.set(h.tenantId, [h, ...(latest.get(h.tenantId) ?? [])].slice(0, 72));
  console.info(
    JSON.stringify({
      msg: "heartbeat",
      tenant: h.tenantId,
      state: heartbeatState(h),
      at: h.at,
    }),
  );
  return Response.json({ accepted: true }, { status: 202 });
}
