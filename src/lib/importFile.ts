import { marked } from "marked";

import { extensionOf } from "./uploadRules";
export { validateUpload, extensionOf } from "./uploadRules";

export type ImportResult = { title: string; html: string };

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

export function titleFromFilename(name: string) {
  const base = name.replace(/\.[^.]+$/, "").trim();
  return (base || "Imported document").slice(0, 120);
}

export function textToHtml(text: string) {
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .filter((p) => p.trim())
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

export function markdownToHtml(md: string) {
  // Raw HTML in the markdown is escaped, so imported files cannot inject markup.
  const renderer = new marked.Renderer();
  renderer.html = ({ text }) => escapeHtml(text);
  return marked.parse(md, { renderer, async: false }) as string;
}

/** Converts an uploaded file's contents into HTML the editor can load. */
export async function fileToHtml(name: string, data: ArrayBuffer): Promise<ImportResult> {
  const ext = extensionOf(name);
  let html: string;
  if (ext === ".docx") {
    const mammoth = await import("mammoth");
    const out = await mammoth.convertToHtml({ buffer: Buffer.from(data) });
    html = out.value;
  } else {
    const text = new TextDecoder("utf-8").decode(data);
    html = ext === ".md" ? markdownToHtml(text) : textToHtml(text);
  }
  return { title: titleFromFilename(name), html };
}
