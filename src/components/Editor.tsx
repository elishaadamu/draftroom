"use client";

import { useEditor, EditorContent, useEditorState, type Editor as TEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useCallback, useEffect, useRef, useState } from "react";
import { markDownloaded, saveDocument } from "@/app/actions";
import DownloadMenu from "@/components/DownloadMenu";
import type { ExportFormat } from "@/lib/exporters";
import { countWords, readingMinutes, timeAgo } from "@/lib/docStats";
import { toast } from "@/lib/toast";

type Status = "saved" | "saving" | "unsaved" | "error";
const SAVE_DELAY_MS = 800;

type Props = {
  id: string;
  initialTitle: string;
  initialContent: string;
  updatedAt: string;
  downloadedAt: string | null;
  isOwner: boolean;
  /** False for view-only access: no toolbar, no editing, no saving. */
  canEdit: boolean;
  ownerName: string;
  sharedWith: string[];
};

const SHORTCUTS: [string, string][] = [
  ["Bold", "Ctrl/⌘ + B"],
  ["Italic", "Ctrl/⌘ + I"],
  ["Underline", "Ctrl/⌘ + U"],
  ["Strikethrough", "Ctrl/⌘ + Shift + S"],
  ["Heading 1 / 2 / 3", "Ctrl/⌘ + Alt + 1 / 2 / 3"],
  ["Bulleted list", "Ctrl/⌘ + Shift + 8, or type - and a space"],
  ["Numbered list", "Ctrl/⌘ + Shift + 7, or type 1. and a space"],
  ["Quote", "Ctrl/⌘ + Shift + B, or type > and a space"],
  ["Undo / Redo", "Ctrl/⌘ + Z / Ctrl/⌘ + Shift + Z"],
];

export default function Editor({ id, initialTitle, initialContent, updatedAt, downloadedAt: initialDownloadedAt, isOwner, canEdit, ownerName, sharedWith }: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [savedAt, setSavedAt] = useState(updatedAt);
  const [editedAt, setEditedAt] = useState(updatedAt);
  const [downloadedAt, setDownloadedAt] = useState(initialDownloadedAt);
  const [exporting, setExporting] = useState(false);
  const [words, setWords] = useState(0);
  const [chars, setChars] = useState(0);
  const [showKeys, setShowKeys] = useState(false);
  const [, setTick] = useState(0);
  const [status, setStatus] = useState<Status>("saved");
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<{ title?: string; content?: string }>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async () => {
    const patch = pending.current;
    if (!Object.keys(patch).length) return;
    pending.current = {};
    setStatus("saving");
    const res = await saveDocument(id, patch);
    if (res.error) {
      // Put the failed changes back so the next attempt includes them.
      pending.current = { ...patch, ...pending.current };
      setStatus("error");
      setError(res.error);
      toast("Changes not saved", "error");
    } else if (!Object.keys(pending.current).length) {
      setStatus("saved");
      setSavedAt(new Date().toISOString());
      setError(null);
    }
  }, [id]);

  const queue = useCallback(
    (patch: { title?: string; content?: string }) => {
      pending.current = { ...pending.current, ...patch };
      setEditedAt(new Date().toISOString());
      setStatus("unsaved");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );

  // Keep "Saved 2 min ago" current.
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (Object.keys(pending.current).length) e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, []);

  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: false })],
    content: initialContent,
    editable: canEdit,
    immediatelyRender: false,
    editorProps: { attributes: { class: "prose", "aria-label": "Document body" } },
    onCreate: ({ editor }) => updateCounts(editor.getText()),
    onUpdate: ({ editor }) => {
      updateCounts(editor.getText());
      queue({ content: editor.getHTML() });
    },
  });

  // Draft until downloaded, and again after any edit made since the last download.
  const isDraft = !downloadedAt || new Date(editedAt) > new Date(downloadedAt);

  async function download(format: ExportFormat) {
    if (!editor) return;
    setExporting(true);
    try {
      if (timer.current) clearTimeout(timer.current);
      await flush(); // download what's saved, so the file and the server agree
      const { exportDocument } = await import("@/lib/exporters");
      await exportDocument(format, title.trim() || "Untitled document", editor.getHTML());
      const res = await markDownloaded(id);
      if (res.at) setDownloadedAt(res.at);
      toast(format === "pdf" ? "Print dialog opened: choose Save as PDF" : "Download started", format === "pdf" ? "info" : "success");
    } catch {
      setError("Could not create the file. Try again or pick another format.");
      toast("Download failed", "error");
    } finally {
      setExporting(false);
    }
  }

  function updateCounts(text: string) {
    setWords(countWords(text.trim()));
    setChars(text.replace(/\s/g, "").length);
  }

  return (
    <div className="editor">
      <div className="titlerow">
        <input
          className="title"
          aria-label="Document title"
          value={title}
          maxLength={120}
          readOnly={!canEdit}
          onChange={(e) => {
            setTitle(e.target.value);
            if (e.target.value.trim()) queue({ title: e.target.value.trim() });
          }}
          onBlur={() => {
            if (!title.trim()) {
              setTitle("Untitled document");
              queue({ title: "Untitled document" });
            }
          }}
        />
        {canEdit && (
        <span className={`status ${status}`} aria-live="polite">
          {status === "saved" ? `Saved ${timeAgo(savedAt)}` : status === "saving" ? "Saving…" : status === "unsaved" ? "Unsaved changes" : "Not saved"}
        </span>
        )}
        {status === "error" && <button onClick={flush}>Retry</button>}
        <span
          className={`draft ${isDraft ? "" : "done"}`}
          title={downloadedAt ? `Last downloaded ${timeAgo(downloadedAt)}` : "Not downloaded yet"}
        >
          {isDraft ? (downloadedAt ? "Draft · changed since download" : "Draft") : "Downloaded"}
        </span>
        <DownloadMenu onPick={download} busy={exporting} />
      </div>
      <div className="docinfo">
        {isOwner ? (
          <span>
            <strong>You own this document.</strong>{" "}
            {sharedWith.length ? `Shared with ${sharedWith.join(", ")}.` : "Only you can see it. Use Share to add teammates."}
          </span>
        ) : (
          <span>
            <strong>Shared with you by {ownerName}.</strong>{" "}
            {canEdit ? "You can edit. Only the owner can share or delete it." : "You have view-only access."}
          </span>
        )}
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {editor && canEdit && <Toolbar editor={editor} onHelp={() => setShowKeys((v) => !v)} helpOpen={showKeys} />}
      {showKeys && (
        <div className="keys" role="region" aria-label="Keyboard shortcuts">
          <h3>Keyboard shortcuts</h3>
          <dl>
            {SHORTCUTS.map(([what, keys]) => (
              <div key={what}><dt>{what}</dt><dd>{keys}</dd></div>
            ))}
          </dl>
        </div>
      )}
      <div className={`sheet ${canEdit ? "" : "readonly"}`}><EditorContent editor={editor} /></div>
      <footer className="edfoot" aria-live="polite">
        <span>{words.toLocaleString("en-GB")} {words === 1 ? "word" : "words"}</span>
        <span>{chars.toLocaleString("en-GB")} characters</span>
        <span>{readingMinutes(words)} min read</span>
        <span className="muted">{canEdit ? "Changes save automatically" : "Read-only"}</span>
      </footer>
    </div>
  );
}

function Toolbar({ editor, onHelp, helpOpen }: { editor: TEditor; onHelp: () => void; helpOpen: boolean }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      quote: e.isActive("blockquote"),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      ul: e.isActive("bulletList"),
      ol: e.isActive("orderedList"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();
  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <B label="Bold (Ctrl+B)" on={s.bold} run={() => c().toggleBold().run()}><b>B</b></B>
      <B label="Italic (Ctrl+I)" on={s.italic} run={() => c().toggleItalic().run()}><i>I</i></B>
      <B label="Underline (Ctrl+U)" on={s.underline} run={() => c().toggleUnderline().run()}><u>U</u></B>
      <B label="Strikethrough" on={s.strike} run={() => c().toggleStrike().run()}><s>S</s></B>
      <span className="sep" />
      <B label="Heading 1" on={s.h1} run={() => c().toggleHeading({ level: 1 }).run()}>H1</B>
      <B label="Heading 2" on={s.h2} run={() => c().toggleHeading({ level: 2 }).run()}>H2</B>
      <B label="Heading 3" on={s.h3} run={() => c().toggleHeading({ level: 3 }).run()}>H3</B>
      <B label="Normal text" run={() => c().setParagraph().run()}>Text</B>
      <span className="sep" />
      <B label="Bulleted list" on={s.ul} run={() => c().toggleBulletList().run()}>• List</B>
      <B label="Numbered list" on={s.ol} run={() => c().toggleOrderedList().run()}>1. List</B>
      <B label="Quote" on={s.quote} run={() => c().toggleBlockquote().run()}>“ Quote</B>
      <B label="Divider line" run={() => c().setHorizontalRule().run()}>― Line</B>
      <span className="sep" />
      <B label="Undo" disabled={!s.canUndo} run={() => c().undo().run()}>Undo</B>
      <B label="Redo" disabled={!s.canRedo} run={() => c().redo().run()}>Redo</B>
      <span className="grow" />
      <B label="Keyboard shortcuts" on={helpOpen} run={onHelp}>Shortcuts</B>
    </div>
  );
}

function B(props: { on?: boolean; label: string; run: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button type="button" title={props.label} aria-label={props.label} aria-pressed={props.on} className={props.on ? "on" : ""} disabled={props.disabled} onClick={props.run}>
      {props.children}
    </button>
  );
}
