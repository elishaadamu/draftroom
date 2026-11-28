// Browser-side export of editor HTML to downloadable files.
import TurndownService from "turndown";
import { AlignmentType, BorderStyle, Document, HeadingLevel, LevelFormat, Packer, Paragraph, TextRun } from "docx";

export type ExportFormat = "docx" | "md" | "txt" | "html" | "pdf";

export const EXPORT_OPTIONS: { format: ExportFormat; label: string; hint: string }[] = [
  { format: "docx", label: "Word (.docx)", hint: "Opens in Word and Google Docs" },
  { format: "pdf", label: "PDF", hint: "Uses your browser's Save as PDF" },
  { format: "md", label: "Markdown (.md)", hint: "Plain text with formatting marks" },
  { format: "html", label: "Web page (.html)", hint: "Opens in any browser" },
  { format: "txt", label: "Plain text (.txt)", hint: "Text only, no formatting" },
];

/** File-system-safe name from the document title. */
export function fileName(title: string, ext: string) {
  const base = title.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "document";
  return `${base}.${ext}`;
}

export function toMarkdown(html: string) {
  const td = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced", hr: "---" });
  td.addRule("underline", { filter: ["u"], replacement: (c) => `<u>${c}</u>` });
  td.addRule("strike", { filter: ["s", "del"], replacement: (c) => `~~${c}~~` });
  return td.turndown(html);
}

export function toText(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("li").forEach((li) => li.prepend(li.parentElement?.tagName === "OL" ? `${[...li.parentElement.children].indexOf(li) + 1}. ` : "• "));
  doc.querySelectorAll("p, h1, h2, h3, li, blockquote, hr").forEach((el) => el.append("\n"));
  return (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

const PRINT_CSS = `body{font:16px/1.6 Georgia,serif;max-width:720px;margin:40px auto;padding:0 24px;color:#111}
h1{font-size:30px;line-height:1.2}h2{font-size:23px}h3{font-size:19px}
blockquote{border-left:3px solid #111;margin:1em 0;padding-left:14px;color:#444}hr{border:0;border-top:1px solid #ccc;margin:2em 0}`;

export function toHtmlFile(title: string, html: string) {
  const safe = title.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe}</title><style>${PRINT_CSS}</style></head><body>${html}</body></html>`;
}

type Marks = { bold?: boolean; italics?: boolean; underline?: object; strike?: boolean };

/** Inline runs (text with bold/italic/underline/strike) from an element's children. */
function runs(node: Node, marks: Marks = {}): TextRun[] {
  const out: TextRun[] = [];
  node.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      if (child.textContent) out.push(new TextRun({ text: child.textContent, ...marks }));
      return;
    }
    if (!(child instanceof HTMLElement)) return;
    const tag = child.tagName;
    if (tag === "BR") return void out.push(new TextRun({ text: "", break: 1 }));
    const next: Marks = { ...marks };
    if (tag === "STRONG" || tag === "B") next.bold = true;
    if (tag === "EM" || tag === "I") next.italics = true;
    if (tag === "U") next.underline = {};
    if (tag === "S" || tag === "DEL") next.strike = true;
    out.push(...runs(child, next));
  });
  return out;
}

const HEADINGS: Record<string, (typeof HeadingLevel)[keyof typeof HeadingLevel]> = {
  H1: HeadingLevel.HEADING_1,
  H2: HeadingLevel.HEADING_2,
  H3: HeadingLevel.HEADING_3,
};

/** Builds a real .docx (headings, lists, quotes and inline formatting are preserved). */
export async function toDocx(title: string, html: string) {
  const body = new DOMParser().parseFromString(html, "text/html").body;
  const paragraphs: Paragraph[] = [];
  let listInstance = 0;

  const walkList = (list: HTMLElement, level: number) => {
    const ordered = list.tagName === "OL";
    const instance = ++listInstance;
    [...list.children].forEach((li) => {
      const textHolder = li.cloneNode(true) as HTMLElement;
      textHolder.querySelectorAll("ul, ol").forEach((n) => n.remove());
      const inner = textHolder.querySelector("p") ?? textHolder;
      paragraphs.push(
        new Paragraph({
          children: runs(inner),
          ...(ordered ? { numbering: { reference: "numbers", level, instance } } : { bullet: { level } }),
        }),
      );
      li.querySelectorAll(":scope > ul, :scope > ol").forEach((sub) => walkList(sub as HTMLElement, Math.min(level + 1, 8)));
    });
  };

  [...body.children].forEach((el) => {
    const tag = el.tagName;
    if (HEADINGS[tag]) paragraphs.push(new Paragraph({ heading: HEADINGS[tag], children: runs(el) }));
    else if (tag === "UL" || tag === "OL") walkList(el as HTMLElement, 0);
    else if (tag === "BLOCKQUOTE")
      [...el.children].forEach((p) =>
        paragraphs.push(
          new Paragraph({
            children: runs(p, { italics: true }),
            indent: { left: 400 },
            border: { left: { style: BorderStyle.SINGLE, size: 12, color: "111111", space: 8 } },
          }),
        ),
      );
    else if (tag === "HR")
      paragraphs.push(new Paragraph({ children: [], border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "CCCCCC", space: 1 } } }));
    else paragraphs.push(new Paragraph({ children: runs(el) }));
  });

  const doc = new Document({
    title,
    creator: "Draftroom",
    numbering: {
      config: [
        {
          reference: "numbers",
          levels: Array.from({ length: 9 }, (_, level) => ({
            level,
            format: LevelFormat.DECIMAL,
            text: `%${level + 1}.`,
            alignment: AlignmentType.START,
            style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
          })),
        },
      ],
    },
    sections: [{ children: paragraphs.length ? paragraphs : [new Paragraph("")] }],
  });
  return Packer.toBlob(doc);
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Opens the browser's print dialog for the document, where "Save as PDF" is available. */
export function printAsPdf(title: string, html: string) {
  const frame = Object.assign(document.createElement("iframe"), { title: "Print preview" });
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.append(frame);
  const w = frame.contentWindow!;
  w.document.open();
  w.document.write(toHtmlFile(title, html));
  w.document.close();
  w.focus();
  setTimeout(() => {
    w.print();
    setTimeout(() => frame.remove(), 1000);
  }, 250);
}

export async function exportDocument(format: ExportFormat, title: string, html: string) {
  switch (format) {
    case "docx":
      return downloadBlob(await toDocx(title, html), fileName(title, "docx"));
    case "md":
      return downloadBlob(new Blob([`# ${title}\n\n${toMarkdown(html)}\n`], { type: "text/markdown" }), fileName(title, "md"));
    case "txt":
      return downloadBlob(new Blob([`${title}\n\n${toText(html)}`], { type: "text/plain" }), fileName(title, "txt"));
    case "html":
      return downloadBlob(new Blob([toHtmlFile(title, html)], { type: "text/html" }), fileName(title, "html"));
    case "pdf":
      return printAsPdf(title, html);
  }
}
