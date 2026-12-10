import { after } from "next/server";
import { consent } from "../../../../lib/consent";
import { behaviour, evidenceFor, isHandlerId } from "../../../../lib/handlers";

/**
 * Nimbus Care's erasure handlers. The data plane POSTs a signed webhook here;
 * the handler verifies it, answers 202 at once, does the work, then posts
 * signed evidence back to the data plane's callback. A retried delivery is
 * acknowledged without doing the work twice.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ handler: string }> },
) {
  const { handler } = await params;
  if (!isHandlerId(handler))
    return Response.json({ error: "unknown_handler" }, { status: 404 });

  const { server, handlerSecrets } = await consent();
  const secrets = handlerSecrets[handler] ?? [];
  const raw = await req.text();
  let hook;
  try {
    hook = server
      .handler({ secrets })
      .verify(raw, req.headers.get("consent-signature"));
  } catch {
    return Response.json({ error: "bad_signature" }, { status: 401 });
  }

  const how = behaviour(handler);
  if (how.fail)
    return Response.json({ error: "handler_unavailable" }, { status: 503 });
  if (hook.duplicate)
    return Response.json({ accepted: true, duplicate: true }, { status: 202 });

  after(async () => {
    await new Promise((r) => setTimeout(r, how.delayMs));
    // …the real work happens here, in Nimbus Care's own databases…
    await server.submitEvidence(
      hook,
      secrets[0]!,
      evidenceFor(handler, new Date()),
    );
  });
  return Response.json({ accepted: true }, { status: 202 });
}
