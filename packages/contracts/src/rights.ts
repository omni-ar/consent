import { z } from "zod";
import { LocalisedText } from "./text";

/**
 * Rights requests (DPDP Act ss. 11–13) and their legal clock.
 *
 * Deadlines are never invented here. DPDP Rules, 2025, Rule 14(3) makes each
 * Data Fiduciary publish the period within which it responds to grievances,
 * "a reasonable period not exceeding ninety days"; the Rules set no fixed
 * period for access, correction or erasure in Rule 14. So every period below
 * is the fiduciary's own published commitment, and only the grievance period
 * carries a legal ceiling, enforced by this schema.
 *
 * VERIFY before quoting dates: Rule 14 commences eighteen months after the
 * Rules' Gazette publication (13/14 Nov 2025), i.e. about 13 May 2027.
 */

export const RequestType = z.enum([
  "access",
  "correction",
  "erasure",
  "grievance",
]);
export type RequestType = z.infer<typeof RequestType>;

/** DPDP Rules, 2025, Rule 14(3): grievance responses within ≤ 90 days. */
export const GRIEVANCE_MAX_DAYS = 90;

const Days = z.number().int().min(1).max(365);

/** Response periods the fiduciary publishes (Rule 14(1), 14(3)), in days. */
export const ResponsePeriods = z.object({
  access: Days,
  correction: Days,
  erasure: Days,
  grievance: Days.max(GRIEVANCE_MAX_DAYS, {
    message: `DPDP Rules 2025, Rule 14(3): a grievance response period may not exceed ${GRIEVANCE_MAX_DAYS} days`,
  }),
});
export type ResponsePeriods = z.infer<typeof ResponsePeriods>;

/** The stamped stages a request moves through, in order (DESIGN.md §7.4). */
export const RequestStage = z.enum([
  "received",
  "verified",
  "sent",
  "evidence",
  "closed",
]);
export type RequestStage = z.infer<typeof RequestStage>;
export const STAGES = RequestStage.options;

export const StageEvent = z.object({
  stage: RequestStage,
  at: z.iso.datetime(),
});
export type StageEvent = z.infer<typeof StageEvent>;

/** One kind of data a handler erased. */
export const ErasedItem = z.object({
  label: LocalisedText,
  handlerId: z.string().min(1),
  erasedAt: z.iso.datetime(),
});
export type ErasedItem = z.infer<typeof ErasedItem>;

/** One kind of data a handler had to keep, with the legal reason and the date it goes. */
export const RetainedItem = z.object({
  label: LocalisedText,
  handlerId: z.string().min(1),
  basis: LocalisedText,
  eraseBy: z.iso.date(),
});
export type RetainedItem = z.infer<typeof RetainedItem>;

export const RightsRequest = z
  .object({
    tenantId: z.string().min(1),
    principalId: z.string().min(1),
    /** Human-readable, e.g. `RQ-2611-0042`. */
    requestId: z.string().regex(/^RQ-\d{4}-\d{4}$/),
    type: RequestType,
    receivedAt: z.iso.datetime(),
    /** The published period that applied when the request arrived. */
    periodDays: Days,
    /** Seconds per legal day: 86400 in real life, e.g. 60 in a compressed demo. */
    legalDaySeconds: z.number().int().positive(),
    stages: z.array(StageEvent).min(1),
    /** Itemised result of an erasure (DESIGN.md §7.6). */
    outcome: z
      .object({
        erased: z.array(ErasedItem),
        retained: z.array(RetainedItem),
      })
      .optional(),
  })
  .superRefine((r, ctx) => {
    if (r.type === "grievance" && r.periodDays > GRIEVANCE_MAX_DAYS) {
      ctx.addIssue({
        code: "custom",
        path: ["periodDays"],
        message: `grievance period exceeds ${GRIEVANCE_MAX_DAYS} days (Rule 14(3))`,
      });
    }
    // Stages start with "received", follow the fixed order, never repeat,
    // and never go back in time.
    let last = -1;
    let lastAt = -Infinity;
    r.stages.forEach((s, i) => {
      const idx = STAGES.indexOf(s.stage);
      const at = Date.parse(s.at);
      if (i === 0 && s.stage !== "received") {
        ctx.addIssue({
          code: "custom",
          path: ["stages", 0],
          message: "first stage must be received",
        });
      }
      if (idx <= last) {
        ctx.addIssue({
          code: "custom",
          path: ["stages", i],
          message: "stages out of order or repeated",
        });
      }
      if (at < lastAt) {
        ctx.addIssue({
          code: "custom",
          path: ["stages", i, "at"],
          message: "stage earlier than the one before it",
        });
      }
      last = idx;
      lastAt = at;
    });
    if (r.stages[0] && r.stages[0].at !== r.receivedAt) {
      ctx.addIssue({
        code: "custom",
        path: ["receivedAt"],
        message: "receivedAt must equal the received stage time",
      });
    }
    if (r.outcome && r.type !== "erasure") {
      ctx.addIssue({
        code: "custom",
        path: ["outcome"],
        message: "only erasure requests carry an erased/retained outcome",
      });
    }
  });
export type RightsRequest = z.infer<typeof RightsRequest>;
