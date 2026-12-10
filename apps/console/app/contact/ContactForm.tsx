"use client";

import { useActionState } from "react";
import { sendContact, type ContactState } from "./actions";
import styles from "./contact.module.css";

export function ContactForm() {
  const [state, action, pending] = useActionState<ContactState, FormData>(
    sendContact,
    {
      ok: false,
      errors: {},
    },
  );
  if (state.ok) {
    return (
      <p className={styles.sent} role="status">
        Thanks. Your message is on its way, and we’ll reply to the email you
        gave.
      </p>
    );
  }
  const err = state.errors;
  const field = (name: "name" | "email" | "message") =>
    err[name]
      ? { "aria-invalid": true, "aria-describedby": `${name}-error` }
      : {};
  return (
    <form action={action} className={styles.form} noValidate>
      {err.form ? (
        <p className={styles.error} role="alert">
          {err.form}
        </p>
      ) : null}
      <label htmlFor="name">Your name</label>
      <input
        id="name"
        name="name"
        autoComplete="name"
        required
        defaultValue={state.values?.name}
        {...field("name")}
      />
      {err.name ? (
        <p id="name-error" className={styles.error}>
          {err.name}
        </p>
      ) : null}

      <label htmlFor="email">Email</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        spellCheck={false}
        required
        defaultValue={state.values?.email}
        {...field("email")}
      />
      {err.email ? (
        <p id="email-error" className={styles.error}>
          {err.email}
        </p>
      ) : null}

      <label htmlFor="organisation">
        Organisation <span className={styles.optional}>(optional)</span>
      </label>
      <input
        id="organisation"
        name="organisation"
        autoComplete="organization"
        defaultValue={state.values?.organisation}
      />

      <label htmlFor="message">How can we help?</label>
      <textarea
        id="message"
        name="message"
        rows={6}
        required
        defaultValue={state.values?.message}
        {...field("message")}
      />
      {err.message ? (
        <p id="message-error" className={styles.error}>
          {err.message}
        </p>
      ) : null}

      {/* Honeypot for bots: hidden from people and from assistive technology. */}
      <div className={styles.trap} aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <button type="submit" className={styles.submit} disabled={pending}>
        {pending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
