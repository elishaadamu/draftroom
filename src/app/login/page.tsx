"use client";

import { useActionState, useState } from "react";
import { signIn, signUp, type ActionResult } from "../actions";

const DEMO = ["alice", "bob", "chen"];

export default function LoginPage() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [inState, inAction, inPending] = useActionState<ActionResult, FormData>(signIn, {});
  const [upState, upAction, upPending] = useActionState<ActionResult, FormData>(signUp, {});
  const signingUp = mode === "up";
  const state = signingUp ? upState : inState;
  const pending = signingUp ? upPending : inPending;

  return (
    <main className="login">
      <div className="brand big"><i />Draftroom</div>
      <form action={signingUp ? upAction : inAction} className="card" key={mode}>
        <h1>{signingUp ? "Create account" : "Sign in"}</h1>
        {signingUp && (
          <label>Name<input name="name" required maxLength={60} autoComplete="name" /></label>
        )}
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength={signingUp ? 8 : undefined}
            autoComplete={signingUp ? "new-password" : "current-password"}
          />
        </label>
        {signingUp && <span className="muted">At least 8 characters.</span>}
        {state.error && <p className="err" role="alert">{state.error}</p>}
        <button className="primary" disabled={pending}>
          {pending ? "Please wait…" : signingUp ? "Create account" : "Sign in"}
        </button>
        <button type="button" onClick={() => setMode(signingUp ? "in" : "up")}>
          {signingUp ? "I already have an account" : "Create an account"}
        </button>
      </form>
      <p className="muted">
        Or use a demo account: {DEMO.map((d) => `${d}@draftroom.test`).join(", ")}. Password: <code>draftroom-demo</code>
      </p>
    </main>
  );
}
