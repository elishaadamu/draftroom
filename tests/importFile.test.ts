import { describe, expect, it } from "vitest";
import { fileToHtml, markdownToHtml, textToHtml, titleFromFilename, validateUpload } from "../src/lib/importFile";

const buf = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

describe("validateUpload", () => {
  it("accepts supported types", () => {
    expect(validateUpload("notes.md", 10)).toBeNull();
    expect(validateUpload("Notes.TXT", 10)).toBeNull();
    expect(validateUpload("report.docx", 10)).toBeNull();
  });
  it("rejects unsupported, empty and oversized files", () => {
    expect(validateUpload("photo.png", 10)).toMatch(/Only/);
    expect(validateUpload("noext", 10)).toMatch(/Only/);
    expect(validateUpload("a.md", 0)).toMatch(/empty/);
    expect(validateUpload("a.md", 3 * 1024 * 1024)).toMatch(/2 MB/);
  });
});

describe("conversion", () => {
  it("keeps markdown structure as rich text", () => {
    const html = markdownToHtml("# Plan\n\n**bold** and *it*\n\n- one\n- two\n\n1. first");
    expect(html).toContain("<h1>Plan</h1>");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<em>it</em>");
    expect(html).toMatch(/<ul>\s*<li>one<\/li>/);
    expect(html).toContain("<ol>");
  });
  it("escapes raw HTML so uploads cannot inject markup", () => {
    expect(markdownToHtml("<script>alert(1)</script>")).not.toContain("<script>");
    expect(textToHtml("<img src=x onerror=alert(1)>")).toBe("<p>&lt;img src=x onerror=alert(1)&gt;</p>");
  });
  it("turns plain text paragraphs into <p> and line breaks into <br>", () => {
    expect(textToHtml("a\nb\n\nc")).toBe("<p>a<br>b</p><p>c</p>");
  });
  it("derives the title from the filename", async () => {
    expect(titleFromFilename("Q3 plan.final.md")).toBe("Q3 plan.final");
    expect(titleFromFilename(".md")).toBe("Imported document");
    const r = await fileToHtml("Meeting notes.txt", buf("hello"));
    expect(r).toEqual({ title: "Meeting notes", html: "<p>hello</p>" });
  });
});
