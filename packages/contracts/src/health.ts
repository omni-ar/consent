import { z } from "zod";

/**
 * The data plane's hourly self-test (journey.md §6.6, §13), and the heartbeat
 * it sends to the control plane. **No personal data**: names of checks,
 * timings, counts and request deadlines only.
 */
export const CheckName = z.enum([
  "table",
  "ledger-write",
  "signature",
  "handlers",
]);
export type CheckName = z.infer<typeof CheckName>;

export const CheckResult = z.object({
  name: CheckName,
  ok: z.boolean(),
  ms: z.number().int().nonnegative(),
  /** Short, PII-free reason when a check fails, e.g. "AccessDeniedException". */
  detail: z.string().max(200).optional(),
});
export type CheckResult = z.infer<typeof CheckResult>;

export const Heartbeat = z.object({
  tenantId: z.string().min(1),
  /** Data-plane template version, for "re-apply template" advice. */
  version: z.string().min(1),
  at: z.iso.datetime(),
  checks: z.array(CheckResult).min(1),
  requests: z.object({
    open: z.number().int().nonnegative(),
    closed: z.number().int().nonnegative(),
    overdue: z.number().int().nonnegative(),
  }),
  nearestDeadlines: z
    .array(
      z.object({ requestId: z.string().min(1), deadlineAt: z.iso.datetime() }),
    )
    .max(5),
});
export type Heartbeat = z.infer<typeof Heartbeat>;

/** healthy: every check passed; degraded: some failed; down: nothing works. */
export function heartbeatState(
  h: Pick<Heartbeat, "checks">,
): "healthy" | "degraded" | "down" {
  const failed = h.checks.filter((c) => !c.ok).length;
  if (failed === 0) return "healthy";
  return failed === h.checks.length ? "down" : "degraded";
}
