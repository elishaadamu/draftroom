"use client";

import { useEditor, EditorContent, useEditorState, type Editor as TEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveDocument } from "@/app/actions";

type Status = "saved" | "saving" | "unsaved" | "error";
const SAVE_DELAY_MS = 800;

export default function Editor({ id, initialTitle, initialContent }: { id: string; initialTitle: string; initialContent: string }) {
  const [title, setTitle] = useState(initialTitle);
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
    } else if (!Object.keys(pending.current).length) {
      setStatus("saved");
      setError(null);
    }
  }, [id]);

  const queue = useCallback(
    (patch: { title?: string; content?: string }) => {
      pending.current = { ...pending.current, ...patch };
      setStatus("unsaved");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );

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
    immediatelyRender: false,
    editorProps: { attributes: { class: "prose", "aria-label": "Document body" } },
    onUpdate: ({ editor }) => queue({ content: editor.getHTML() }),
  });

  return (
    <div className="editor">
      <div className="titlerow">
        <input
          className="title"
          aria-label="Document title"
          value={title}
          maxLength={120}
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
        <span className={`status ${status}`} aria-live="polite">
          {status === "saved" ? "All changes saved" : status === "saving" ? "Saving…" : status === "unsaved" ? "Unsaved changes" : "Not saved"}
        </span>
        {status === "error" && <button onClick={flush}>Retry</button>}
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {editor && <Toolbar editor={editor} />}
      <div className="sheet"><EditorContent editor={editor} /></div>
    </div>
  );
}

function Toolbar({ editor }: { editor: TEditor }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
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
      <span className="sep" />
      <B label="Heading 1" on={s.h1} run={() => c().toggleHeading({ level: 1 }).run()}>H1</B>
      <B label="Heading 2" on={s.h2} run={() => c().toggleHeading({ level: 2 }).run()}>H2</B>
      <B label="Heading 3" on={s.h3} run={() => c().toggleHeading({ level: 3 }).run()}>H3</B>
      <B label="Normal text" run={() => c().setParagraph().run()}>Text</B>
      <span className="sep" />
      <B label="Bulleted list" on={s.ul} run={() => c().toggleBulletList().run()}>• List</B>
      <B label="Numbered list" on={s.ol} run={() => c().toggleOrderedList().run()}>1. List</B>
      <span className="sep" />
      <B label="Undo" disabled={!s.canUndo} run={() => c().undo().run()}>Undo</B>
      <B label="Redo" disabled={!s.canRedo} run={() => c().redo().run()}>Redo</B>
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
