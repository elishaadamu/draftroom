"use client";

import { useRef, useState, useTransition } from "react";
import { shareDocument, unshareDocument } from "@/app/actions";

type Share = { user_id: string; display_name: string; email: string };

type Person = { email: string; display_name: string };

export default function SharePanel({ docId, shares, people }: { docId: string; shares: Share[]; people: Person[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const sharedEmails = new Set(shares.map((s) => s.email));
  const available = people.filter((p) => !sharedEmails.has(p.email));

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await shareDocument(docId, email);
      setError(res.error ?? null);
      if (res.ok) setEmail("");
    });
  };

  const remove = (userId: string) =>
    start(async () => {
      const res = await unshareDocument(docId, userId);
      setError(res.error ?? null);
    });

  return (
    <>
      <button className="primary" onClick={() => dialog.current?.showModal()}>
        Share{shares.length ? ` (${shares.length})` : ""}
      </button>
      <dialog ref={dialog} className="share">
        <h2>Share document</h2>
        <p className="muted">People you add can open and edit it. Only you, the owner, can share or delete it.</p>
        <form onSubmit={add} className="row">
          <select required aria-label="Person to share with" value={email} onChange={(e) => setEmail(e.target.value)} disabled={!available.length}>
            <option value="">{available.length ? "Choose a person…" : "Everyone already has access"}</option>
            {available.map((p) => (
              <option key={p.email} value={p.email}>{p.display_name} ({p.email})</option>
            ))}
          </select>
          <button className="primary" disabled={pending || !email}>{pending ? "…" : "Add"}</button>
        </form>
        {error && <p className="err" role="alert">{error}</p>}
        <ul className="people">
          {shares.length === 0 && <li className="muted">Not shared with anyone yet.</li>}
          {shares.map((s) => (
            <li key={s.user_id}>
              <span>{s.display_name} <span className="muted">{s.email}</span></span>
              <button onClick={() => remove(s.user_id)} disabled={pending}>Remove</button>
            </li>
          ))}
        </ul>
        <button onClick={() => dialog.current?.close()}>Done</button>
      </dialog>
    </>
  );
}
