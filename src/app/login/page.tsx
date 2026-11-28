"use client";

import { useActionState } from "react";
import { signIn, type ActionResult } from "../actions";

const DEMO = ["alice", "bob", "chen"];

export default function LoginPage() {
  const [state, action, pending] = useActionState<ActionResult, FormData>(signIn, {});
  return (
    <main className="login">
      <div className="brand big"><i />Draftroom</div>
      <form action={action} className="card">
        <h1>Sign in</h1>
        <label>Email<input name="email" type="email" required autoComplete="email" defaultValue="alice@draftroom.test" /></label>
        <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
        {state.error && <p className="err" role="alert">{state.error}</p>}
        <button className="primary" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="muted">
        Demo accounts: {DEMO.map((d) => `${d}@draftroom.test`).join(", ")}. Password: <code>draftroom-demo</code>
      </p>
    </main>
  );
}
