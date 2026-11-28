"use client";

import { useEffect, useState } from "react";
import type { ToastDetail } from "@/lib/toast";

type Item = ToastDetail & { id: number; leaving?: boolean };
const SHOW_MS = 3500;

/** Bottom-right notifications. Mounted once in the root layout so they survive page changes. */
export default function Toaster() {
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    let next = 0;
    const dismiss = (id: number) => {
      setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
      setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 200);
    };
    const onToast = (e: Event) => {
      const id = ++next;
      setItems((list) => [...list.slice(-3), { ...(e as CustomEvent<ToastDetail>).detail, id }]);
      setTimeout(() => dismiss(id), SHOW_MS);
    };
    window.addEventListener("draftroom:toast", onToast);
    return () => window.removeEventListener("draftroom:toast", onToast);
  }, []);

  return (
    <div className="toaster" aria-live="polite" aria-atomic="false">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.kind} ${t.leaving ? "out" : ""}`} role={t.kind === "error" ? "alert" : "status"}>
          <span className="ticon" aria-hidden="true">{t.kind === "success" ? "✓" : t.kind === "error" ? "!" : "i"}</span>
          <span>{t.message}</span>
          <button aria-label="Dismiss" onClick={() => setItems((l) => l.filter((x) => x.id !== t.id))}>×</button>
        </div>
      ))}
    </div>
  );
}
