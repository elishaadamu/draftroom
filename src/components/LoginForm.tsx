"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { signIn, signUp, type ActionResult } from "@/app/actions";

export default function LoginForm({ initialMode }: { initialMode: "in" | "up" }) {
  const [mode, setMode] = useState<"in" | "up">(initialMode);
  const [inState, inAction, inPending] = useActionState<ActionResult, FormData>(signIn, {});
  const [upState, upAction, upPending] = useActionState<ActionResult, FormData>(signUp, {});
  const signingUp = mode === "up";
  const state = signingUp ? upState : inState;
  const pending = signingUp ? upPending : inPending;

  return (
    <main className="login">
      <Link href="/" className="brand big"><i />Draftroom</Link>
      <form action={signingUp ? upAction : inAction} className="card" key={mode}>
        <h1>{signingUp ? "Create your account" : "Welcome back"}</h1>
        <p className="muted">{signingUp ? "Start writing and sharing in under a minute." : "Sign in to see your documents."}</p>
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
      <Link href="/" className="muted">← Back to home</Link>
    </main>
  );
}
