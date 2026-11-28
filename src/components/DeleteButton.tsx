"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { removeDocument } from "@/app/actions";

/** Delete with an inline "are you sure?" step. Goes home afterwards unless `stay` is set. */
export default function DeleteButton({ id, title, stay, compact }: { id: string; title: string; stay?: boolean; compact?: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  if (!confirming) {
    return (
      <button className={`danger ${compact ? "sm" : ""}`} onClick={() => setConfirming(true)}>
        Delete
      </button>
    );
  }
  return (
    <span className="confirm" role="alertdialog" aria-label={`Delete ${title}?`}>
      <span>Delete &ldquo;{title}&rdquo;? This can&rsquo;t be undone.</span>
      <button
        className="danger solid sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await removeDocument(id);
            if (res.error) return setError(res.error);
            if (stay) router.refresh();
            else router.push("/");
          })
        }
      >
        {pending ? "Deleting…" : "Yes, delete"}
      </button>
      <button className="sm" disabled={pending} onClick={() => setConfirming(false)}>Cancel</button>
      {error && <span className="err">{error}</span>}
    </span>
  );
}
