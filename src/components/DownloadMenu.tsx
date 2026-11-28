"use client";

import { useEffect, useRef, useState } from "react";
import { EXPORT_OPTIONS, type ExportFormat } from "@/lib/exporters";

/** "Download" button with a format menu. Calls onPick; the parent does the export. */
export default function DownloadMenu({ onPick, busy }: { onPick: (f: ExportFormat) => void; busy?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className="menu" ref={ref}>
      <button aria-haspopup="menu" aria-expanded={open} disabled={busy} onClick={() => setOpen((v) => !v)}>
        {busy ? "Preparing…" : "Download ▾"}
      </button>
      {open && (
        <ul role="menu" className="menulist">
          {EXPORT_OPTIONS.map((o) => (
            <li key={o.format} role="none">
              <button
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onPick(o.format);
                }}
              >
                <strong>{o.label}</strong>
                <span className="muted">{o.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
