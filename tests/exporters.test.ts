// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { fileName, toDocx, toHtmlFile, toMarkdown, toText } from "../src/lib/exporters";

const HTML =
  "<h1>Plan</h1><p>Some <strong>bold</strong>, <em>italic</em>, <u>under</u> and <s>gone</s>.</p>" +
  "<ul><li><p>one</p></li><li><p>two</p></li></ul><ol><li><p>first</p></li></ol><blockquote><p>quoted</p></blockquote><hr>";

describe("exporters", () => {
  it("makes safe file names from titles", () => {
    expect(fileName('Q3: plan / "final"', "md")).toBe("Q3 plan final.md");
    expect(fileName("   ", "txt")).toBe("document.txt");
  });

  it("converts to Markdown with formatting kept", () => {
    const md = toMarkdown(HTML);
    expect(md).toContain("# Plan");
    expect(md).toContain("**bold**");
    expect(md).toContain("_italic_");
    expect(md).toContain("~~gone~~");
    expect(md).toMatch(/^-\s+one$/m);
    expect(md).toMatch(/^1\.\s+first$/m);
    expect(md).toContain("> quoted");
  });

  it("converts to plain text with bullets and numbers", () => {
    const txt = toText(HTML);
    expect(txt).toContain("Plan");
    expect(txt).toContain("• one");
    expect(txt).toContain("1. first");
    expect(txt).not.toContain("<");
  });

  it("escapes the title in the HTML file", () => {
    expect(toHtmlFile("<b>x</b>", "<p>hi</p>")).toContain("<title>&lt;b&gt;x&lt;/b&gt;</title>");
  });

  it("builds a non-empty .docx", async () => {
    const blob = await toDocx("Plan", HTML);
    expect(blob.size).toBeGreaterThan(1000);
    const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
    expect(String.fromCharCode(...head)).toBe("PK"); // .docx is a zip file
  });
});
