import { z } from "zod";

/** Text in both v1 languages (DPDP s.5: English or an Eighth-Schedule language). */
export const LocalisedText = z.object({
  en: z.string().min(1),
  hi: z.string().min(1),
});
export type LocalisedText = z.infer<typeof LocalisedText>;
