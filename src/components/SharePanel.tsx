"use client";

import { useRef, useState, useTransition } from "react";
import { decideRequest, revokeInvite, shareDocument, unshareDocument, updateShareRole, type ActionResult } from "@/app/actions";
import { toast } from "@/lib/toast";

type Role = "viewer" | "editor";
export type Share = { userId: string; role: Role; name: string; email: string };
export type Invite = { id: string; email: string; role: Role };
export type Request = { id: string; message: string | null; name: string; email: string; createdAt: string };

function RolePicker({ value, onChange, disabled, label }: { value: Role; onChange: (r: Role) => void; disabled?: boolean; label: string }) {
  return (
    <select className="role" aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as Role)}>
      <option value="editor">Can edit</option>
      <option value="viewer">Can view</option>
    </select>
  );
}

export default function SharePanel({ docId, title, shares, invites, requests }: { docId: string; title: string; shares: Share[]; invites: Invite[]; requests: Request[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("editor");
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<ActionResult>, after?: () => void, done?: string) =>
    start(async () => {
      const res = await fn();
      // Long messages (e.g. a link to copy) stay in the dialog; short outcomes become toasts.
      setResult(res.error || (res.message && res.message.includes("http")) ? res : null);
      if (res.error) toast(res.error, "error");
      else if (res.message && !res.message.includes("http")) toast(res.message);
      else if (done) toast(done);
      if (res.ok) after?.();
    });

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => shareDocument(docId, email, role), () => setEmail(""));
  };

  const people = shares.length + invites.length;

  return (
    <>
      <button className="primary sharebtn" onClick={() => dialog.current?.showModal()}>
        Share{people ? ` (${people})` : ""}
        {requests.length > 0 && <span className="dot" aria-label={`${requests.length} access requests`}>{requests.length}</span>}
      </button>
      <dialog ref={dialog} className="share">
        <h2>Share &ldquo;{title}&rdquo;</h2>
        <p className="muted">Enter any email address. People without an account get an email inviting them to sign up, then the document opens for them.</p>

        <form onSubmit={add} className="sharerow">
          <input type="email" required placeholder="name@example.com" aria-label="Email to share with" value={email} onChange={(e) => setEmail(e.target.value)} />
          <RolePicker value={role} onChange={setRole} label="Access for the new person" />
          <button className="primary" disabled={pending}>{pending ? "Sending…" : "Send"}</button>
        </form>
        {result?.error && <p className="err" role="alert">{result.error}</p>}
        {result?.message && <p className="okmsg" role="status">{result.message}</p>}

        {requests.length > 0 && (
          <>
            <h3>Access requests</h3>
            <ul className="people">
              {requests.map((r) => (
                <li key={r.id} className="req">
                  <div>
                    <strong>{r.name}</strong> <span className="muted">{r.email}</span>
                    <div className="muted">wants to edit</div>
                    {r.message && <q>{r.message}</q>}
                  </div>
                  <div className="btns">
                    <button className="primary" disabled={pending} onClick={() => run(() => decideRequest(docId, r.id, true), undefined, `${r.name} can now edit`)}>Approve</button>
                    <button disabled={pending} onClick={() => run(() => decideRequest(docId, r.id, false), undefined, "Request declined")}>Decline</button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3>People with access</h3>
        <ul className="people">
          {people === 0 && <li className="muted">Only you can see this document.</li>}
          {shares.map((s) => (
            <li key={s.userId}>
              <span>{s.name} <span className="muted">{s.email}</span></span>
              <div className="btns">
                <RolePicker value={s.role} disabled={pending} label={`Access for ${s.name}`} onChange={(r) => run(() => updateShareRole(docId, s.userId, r), undefined, `${s.name} can now ${r === "editor" ? "edit" : "view"}`)} />
                <button disabled={pending} onClick={() => run(() => unshareDocument(docId, s.userId), undefined, `Removed ${s.name}`)}>Remove</button>
              </div>
            </li>
          ))}
          {invites.map((i) => (
            <li key={i.id}>
              <span>{i.email} <span className="pill">Invited, not signed up yet</span></span>
              <div className="btns">
                <span className="muted">{i.role === "editor" ? "Can edit" : "Can view"}</span>
                <button disabled={pending} onClick={() => run(() => revokeInvite(docId, i.id), undefined, "Invite cancelled")}>Cancel</button>
              </div>
            </li>
          ))}
        </ul>
        <button onClick={() => dialog.current?.close()}>Done</button>
      </dialog>
    </>
  );
}
