// Shared site details for metadata, sitemap and structured data.
export const SITE = {
  name: "Draftroom",
  title: "Draftroom: shared documents for teams",
  description:
    "Draftroom is a lightweight collaborative document editor. Write with rich formatting, import .txt, .md and .docx files, and share documents with view or edit access. Free to start.",
  url: (process.env.APP_URL?.trim().replace(/^(["'])(.*)\1$/, "$2") || "http://localhost:3000").replace(/\/$/, ""),
  keywords: [
    "collaborative document editor",
    "online document editor",
    "share documents",
    "team docs",
    "rich text editor",
    "import docx",
    "markdown editor",
    "Google Docs alternative",
  ],
};
