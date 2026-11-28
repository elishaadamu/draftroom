// Tiny toast bus: call toast("Saved") from any client component; <Toaster/> shows it.
export type ToastKind = "success" | "error" | "info";
export type ToastDetail = { message: string; kind: ToastKind };

export function toast(message: string, kind: ToastKind = "success") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<ToastDetail>("draftroom:toast", { detail: { message, kind } }));
}
