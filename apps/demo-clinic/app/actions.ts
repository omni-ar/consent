"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { consent } from "../lib/consent";

const SignUp = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  purposes: z.array(z.string().regex(/^[a-z][a-z0-9-]{1,39}$/)).max(20),
});

export interface SignUpState {
  error: string | null;
}

/**
 * Sign-up: records a grant for each purpose the person ticked, through the
 * server SDK. Nothing is recorded for unticked boxes: no choice, no consent.
 */
export async function signUp(
  _prev: SignUpState,
  form: FormData,
): Promise<SignUpState> {
  const parsed = SignUp.safeParse({
    email: form.get("email"),
    purposes: form.getAll("purpose"),
  });
  if (!parsed.success) return { error: "Enter a valid email address." };
  const { server } = await consent();
  const notice = await server.notice();
  const known = new Set(notice.purposes.map((p) => p.id));
  for (const id of parsed.data.purposes) {
    if (known.has(id)) await server.record(parsed.data.email, id, "grant");
  }
  redirect("/welcome");
}
