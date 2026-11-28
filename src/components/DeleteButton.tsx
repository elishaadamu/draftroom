"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { removeDocument } from "@/app/actions";
import { toast } from "@/lib/toast";

/** Delete button that confirms in a modal. Goes home afterwards unless `stay` is set. */
export default function DeleteButton({ id, title, stay, compact }: { id: string; title: string; stay?: boolean; compact?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const confirm = () =>
    start(async () => {
      const res = await removeDocument(id);
      if (res.error) {
        setError(res.error);
        return;
      }
      dialog.current?.close();
      toast(`"${title}" deleted`);
      if (stay) router.refresh();
      else router.push("/");
    });

  return (
    <>
      <button className={`danger ${compact ? "sm" : ""}`} onClick={() => { setError(null); dialog.current?.showModal(); }}>
        Delete
      </button>
      <dialog
        ref={dialog}
        className="modal"
        aria-labelledby={`del-${id}`}
        onClick={(e) => {
          if (e.target === e.currentTarget && !pending) dialog.current?.close(); // click on backdrop
        }}
      >
        <div className="modal-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
        <h2 id={`del-${id}`}>Delete document?</h2>
        <p>
          <strong>&ldquo;{title}&rdquo;</strong> will be permanently deleted, including everyone&rsquo;s access to it. This can&rsquo;t be undone.
        </p>
        {error && <p className="err" role="alert">{error}</p>}
        <div className="modal-actions">
          <button onClick={() => dialog.current?.close()} disabled={pending} autoFocus>Cancel</button>
          <button className="danger solid" onClick={confirm} disabled={pending}>{pending ? "Deleting…" : "Delete"}</button>
        </div>
      </dialog>
    </>
  );
}
