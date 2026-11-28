"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { decideRequest } from "@/app/actions";
import { timeAgo } from "@/lib/docStats";
import { toast } from "@/lib/toast";

export type PendingRequest = {
  id: string;
  documentId: string;
  title: string;
  name: string;
  email: string;
  message: string | null;
  createdAt: string;
  currentRole: "viewer" | null;
};

/** Access requests on documents you own, with Approve / Decline right on the home page. */
export default function PendingRequests({ requests }: { requests: PendingRequest[] }) {
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  if (!requests.length) return null;

  const decide = (r: PendingRequest, approve: boolean) => {
    setBusyId(r.id);
    start(async () => {
      const res = await decideRequest(r.documentId, r.id, approve);
      setError(res.error ?? null);
      if (res.error) toast(res.error, "error");
      else toast(approve ? `${r.name} can now edit "${r.title}"` : "Request declined");
      setBusyId(null);
      router.refresh();
    });
  };

  return (
    <section className="approvals" aria-labelledby="approvals-title">
      <h2 id="approvals-title">
        Waiting for your approval <span className="count alert">{requests.length}</span>
      </h2>
      {error && <p className="err" role="alert">{error}</p>}
      <ul>
        {requests.map((r) => (
          <li key={r.id}>
            <div className="who">
              <strong>{r.name}</strong> <span className="muted">{r.email}</span>
              <div>
                wants to <strong>edit</strong> <Link href={`/docs/${r.documentId}`}>&ldquo;{r.title}&rdquo;</Link>
                <span className="muted"> · {r.currentRole === "viewer" ? "currently can view" : "no access yet"} · {timeAgo(r.createdAt)}</span>
              </div>
              {r.message && <q>{r.message}</q>}
            </div>
            <div className="btns">
              <button className="primary sm" disabled={pending} onClick={() => decide(r, true)}>
                {busyId === r.id && pending ? "…" : "Approve"}
              </button>
              <button className="sm" disabled={pending} onClick={() => decide(r, false)}>Decline</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
