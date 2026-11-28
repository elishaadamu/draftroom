// Upload rules shared by the browser (instant feedback) and the server (enforcement).
export const ALLOWED_EXTENSIONS = [".txt", ".md", ".docx"] as const;
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export function extensionOf(name: string) {
  const i = name.lastIndexOf(".");
  return i === -1 ? "" : name.slice(i).toLowerCase();
}

/** Checks name and size. Returns an error message, or null if the file is acceptable. */
export function validateUpload(name: string, size: number): string | null {
  if (!(ALLOWED_EXTENSIONS as readonly string[]).includes(extensionOf(name))) {
    return "Only .txt, .md and .docx files can be imported.";
  }
  if (size === 0) return "The file is empty.";
  if (size > MAX_UPLOAD_BYTES) return "Files must be 2 MB or smaller.";
  return null;
}
