"use client";

import { useActionState } from "react";
import { signUp, type SignUpState } from "./actions";

interface PurposeView {
  id: string;
  name: string;
  why: string;
}

export function SignUpForm({ purposes }: { purposes: PurposeView[] }) {
  const [state, action, pending] = useActionState<SignUpState, FormData>(
    signUp,
    { error: null },
  );
  return (
    <form action={action} className="card">
      <label htmlFor="email">Email</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        spellCheck={false}
        required
        placeholder="you@example.test"
        aria-describedby={state.error ? "email-error" : undefined}
      />
      {state.error ? (
        <p id="email-error" className="error" role="alert">
          {state.error}
        </p>
      ) : null}

      <fieldset>
        <legend>What we may use your data for</legend>
        <p className="hint">
          Each one is your choice. You can change any of them later.
        </p>
        {purposes.map((p) => (
          <label key={p.id} className="choice">
            <input type="checkbox" name="purpose" value={p.id} />
            <span>
              <strong>{p.name}</strong>
              <span className="why">{p.why}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <button type="submit" disabled={pending}>
        {pending ? "Creating your account…" : "Create account"}
      </button>
    </form>
  );
}
