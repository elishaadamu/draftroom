"use client";

import { useActionState, useRef, useState } from "react";
import { importDocument, type ActionResult } from "@/app/actions";
import { validateUpload } from "@/lib/uploadRules";
import { toast } from "@/lib/toast";

export default function UploadForm() {
  const [state, action, pending] = useActionState<ActionResult, FormData>(importDocument, {});
  const [localError, setLocalError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form ref={formRef} action={action} className="upload">
      <label className={`filebtn ${pending ? "busy" : ""}`}>
        {pending ? "Importing…" : "Import file"}
        <input
          type="file"
          name="file"
          accept=".txt,.md,.docx"
          disabled={pending}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const err = validateUpload(f.name, f.size);
            setLocalError(err);
            if (err) toast(err, "error");
            if (!err) formRef.current?.requestSubmit();
          }}
        />
      </label>
      <span className="muted">.txt, .md or .docx, up to 2 MB. Becomes a new editable document.</span>
      {(localError || state.error) && <p className="err" role="alert">{localError || state.error}</p>}
    </form>
  );
}
