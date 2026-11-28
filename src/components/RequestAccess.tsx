"use client";

import { useState, useTransition } from "react";
import { requestAccess } from "@/app/actions";
import { toast } from "@/lib/toast";

type Props = {
  docId: string;
  /** "viewer": can read, asking to edit. "none": no access at all. */
  kind: "viewer" | "none";
  status: string | null;
  email: string;
};

export default function RequestAccess({ docId, kind, status, email }: Props) {
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<{ error?: string; message?: string } | null>(null);
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(kind === "none");
  const waiting = status === "pending" || !!result?.message;

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await requestAccess(docId, message);
      setResult(res);
      if (res.error) toast(res.error, "error");
      else toast("Request sent to the owner");
    });
  };

  const form = (
    <form onSubmit={send} className="reqform">
      <label>
        Message to the owner (optional)
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} rows={3} placeholder="I'd like to help edit the intro section." />
      </label>
      <button className="primary" disabled={pending}>{pending ? "Sending…" : "Request edit access"}</button>
    </form>
  );

  if (kind === "none") {
    return (
      <div className="noaccess">
        <div className="lock" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="34" height="34"><path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
        </div>
        <h1>You need access</h1>
        <p className="muted">
          This document hasn&rsquo;t been shared with <strong>{email}</strong>. Ask the owner for access and you&rsquo;ll get an email when they respond.
        </p>
        {status === "denied" && !result && <p className="err">Your last request was declined. You can ask again.</p>}
        {waiting ? <p className="okmsg">{result?.message ?? "Request sent. Waiting for the owner to respond."}</p> : form}
        {result?.error && <p className="err" role="alert">{result.error}</p>}
      </div>
    );
  }

  return (
    <div className="viewbar" role="status">
      <div>
        <strong>View only.</strong> You can read this document but not change it.
        {status === "denied" && !result && <span className="err"> Your last edit request was declined.</span>}
      </div>
      {waiting ? (
        <span className="okmsg">{result?.message ?? "Edit access requested. Waiting for the owner."}</span>
      ) : open ? null : (
        <button className="primary" onClick={() => setOpen(true)}>Request edit access</button>
      )}
      {open && !waiting && <div className="full">{form}</div>}
      {result?.error && <p className="err full" role="alert">{result.error}</p>}
    </div>
  );
}
