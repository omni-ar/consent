import { z } from "zod";

/** Text in both v1 languages (DPDP s.5: English or an Eighth-Schedule language). */
export const LocalisedText = z.object({
  en: z.string().min(1),
  hi: z.string().min(1),
});
export type LocalisedText = z.infer<typeof LocalisedText>;

/** `v001`, `v002`, … Every consent event records the notice version it was given under. */
export const NoticeVersion = z.string().regex(/^v\d{3}$/);

/** A stable, URL-safe purpose id, such as `consultations`. */
export const PurposeId = z.string().regex(/^[a-z][a-z0-9-]{1,39}$/);

/**
 * One purpose in an itemised notice (DPDP s.5, s.6): what data, why, for how long,
 * and what happens if consent is withdrawn. Plain language first; the exact
 * wording sits behind a disclosure.
 */
export const Purpose = z.object({
  id: PurposeId,
  name: LocalisedText,
  /** One plain-language sentence: why this data is used. */
  why: LocalisedText,
  /** The personal data items used, in plain words. */
  dataItems: z.array(LocalisedText).min(1),
  /** How long it is kept, and on what basis. */
  retention: LocalisedText,
  /** What changes for the person if they withdraw. Never a threat, only facts. */
  ifWithdrawn: LocalisedText,
  /** The precise notice wording. */
  exactWording: LocalisedText,
});
export type Purpose = z.infer<typeof Purpose>;

/** A versioned, itemised notice published by a Data Fiduciary (our customer). */
export const Notice = z.object({
  tenantId: z.string().min(1),
  version: NoticeVersion,
  publishedAt: z.iso.datetime(),
  fiduciary: z.object({
    name: z.string().min(1),
    grievanceEmail: z.email(),
  }),
  purposes: z
    .array(Purpose)
    .min(1)
    .refine((ps) => new Set(ps.map((p) => p.id)).size === ps.length, {
      message: "purpose ids must be unique",
    }),
});
export type Notice = z.infer<typeof Notice>;
