"use server";

import { headers } from "next/headers";
import { createTransport } from "nodemailer";
import { z } from "zod";

export interface ContactState {
  ok: boolean;
  errors: Partial<Record<"name" | "email" | "message" | "form", string>>;
  values?: {
    name: string;
    email: string;
    organisation: string;
    message: string;
  };
}

const Contact = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(120, "Use 120 characters or fewer."),
  email: z.email("Enter an email address like name@example.com.").max(254),
  organisation: z.string().trim().max(160).optional().default(""),
  message: z
    .string()
    .trim()
    .min(10, "Write a little more, so we can help (10 characters or more).")
    .max(4000, "Keep it under 4,000 characters."),
});

// A small per-visitor limit: 5 messages an hour. Enough for people, not for bots.
const sent = new Map<string, number[]>();
const HOUR = 3_600_000;

function allowed(key: string): boolean {
  const now = Date.now();
  const recent = (sent.get(key) ?? []).filter((t) => now - t < HOUR);
  if (recent.length >= 5) return false;
  sent.set(key, [...recent, now]);
  return true;
}

/** The contact form (§21 item 20): validated, rate-limited, sent by SMTP. */
export async function sendContact(
  _prev: ContactState,
  form: FormData,
): Promise<ContactState> {
  const values = {
    name: String(form.get("name") ?? ""),
    email: String(form.get("email") ?? ""),
    organisation: String(form.get("organisation") ?? ""),
    message: String(form.get("message") ?? ""),
  };
  // Honeypot: people never see or fill this field; bots do. Pretend it worked.
  if (String(form.get("website") ?? "") !== "") return { ok: true, errors: {} };

  const parsed = Contact.safeParse(values);
  if (!parsed.success) {
    const errors: ContactState["errors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as keyof ContactState["errors"];
      errors[field] ??= issue.message;
    }
    return { ok: false, errors, values };
  }

  const h = await headers();
  const who = h.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!allowed(who)) {
    return {
      ok: false,
      errors: { form: "Too many messages from here. Try again in an hour." },
      values,
    };
  }

  try {
    await createTransport({
      host: process.env.CONTACT_SMTP_HOST ?? "localhost",
      port: Number(process.env.CONTACT_SMTP_PORT ?? 1025),
      secure: false,
    }).sendMail({
      from: process.env.CONTACT_FROM ?? "website@consent.example",
      to: process.env.CONTACT_TO ?? "hello@consent.example",
      replyTo: parsed.data.email,
      subject: `Contact form: ${parsed.data.name}${parsed.data.organisation ? ` (${parsed.data.organisation})` : ""}`,
      text: `${parsed.data.message}\n\n— ${parsed.data.name} <${parsed.data.email}>`,
    });
  } catch {
    return {
      ok: false,
      errors: {
        form: "We couldn’t send that just now. Please try again in a few minutes.",
      },
      values,
    };
  }
  return { ok: true, errors: {} };
}
