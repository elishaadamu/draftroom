"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { timeAgo } from "@/lib/docStats";
import { saveDocument } from "@/app/actions";
import DeleteButton from "@/components/DeleteButton";
import { toast } from "@/lib/toast";

export type DocCard = {
  id: string;
  title: string;
  snippet: string;
  words: number;
  updatedAt: string;
  mine: boolean;
  ownerName: string;
  sharedWith: string[];
  canEdit: boolean;
  downloadedAt: string | null;
};

type Tab = "all" | "mine" | "shared" | "drafts";

const isDraft = (d: DocCard) => !d.downloadedAt || new Date(d.updatedAt) > new Date(d.downloadedAt);

export default function DocBrowser({ docs }: { docs: DocCard[] }) {
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");

  const counts = {
    all: docs.length,
    mine: docs.filter((d) => d.mine).length,
    shared: docs.filter((d) => !d.mine).length,
    drafts: docs.filter(isDraft).length,
  };

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return docs.filter(
      (d) =>
        (tab === "all" || (tab === "drafts" ? isDraft(d) : (tab === "mine") === d.mine)) &&
        (!needle || d.title.toLowerCase().includes(needle) || d.snippet.toLowerCase().includes(needle)),
    );
  }, [docs, tab, q]);

  const mine = visible.filter((d) => d.mine);
  const shared = visible.filter((d) => !d.mine);

  return (
    <section className="browser">
      <div className="filters">
        <div className="tabs" role="tablist" aria-label="Filter documents">
          {(
            [
              ["all", "All"],
              ["mine", "My documents"],
              ["shared", "Shared with me"],
              ["drafts", "Drafts"],
            ] as const
          ).map(([key, label]) => (
            <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? "on" : ""} onClick={() => setTab(key)}>
              {label} <span className="count">{counts[key]}</span>
            </button>
          ))}
        </div>
        <input type="search" placeholder="Search titles and text…" aria-label="Search documents" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {docs.length === 0 ? (
        <div className="emptybox">
          <h2>No documents yet</h2>
          <p className="muted">Create a blank document or import a .txt, .md or .docx file to get started. Documents others share with you will appear here too.</p>
        </div>
      ) : visible.length === 0 ? (
        <div className="emptybox">
          <h2>Nothing matches</h2>
          <p className="muted">{q ? `No documents match “${q}”.` : "Nothing in this list yet."}</p>
        </div>
      ) : (
        <>
          {tab !== "shared" && (
            <Group title="My documents" docs={mine} empty="You haven't created any documents yet." />
          )}
          {tab !== "mine" && (
            <Group title="Shared with me" docs={shared} empty="Nothing has been shared with you yet. When a teammate shares a document, it shows up here." />
          )}
        </>
      )}
    </section>
  );
}

function Group({ title, docs, empty }: { title: string; docs: DocCard[]; empty: string }) {
  return (
    <div className="group">
      <h2>{title} <span className="count">{docs.length}</span></h2>
      {docs.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul className="cards">
          {docs.map((d) => (
            <Card key={d.id} d={d} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Card({ d }: { d: DocCard }) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(d.title);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const draft = isDraft(d);

  const rename = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await saveDocument(d.id, { title: name });
      if (res.error) return setError(res.error);
      setError(null);
      setRenaming(false);
      toast("Document renamed");
      router.refresh();
    });
  };

  return (
    <li className="cardwrap">
      {renaming ? (
        <form className="card-doc renaming" onSubmit={rename}>
          <label className="body">
            <span className="muted">Rename document</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required autoFocus aria-label="New title" />
            {error && <span className="err">{error}</span>}
            <span className="row">
              <button className="primary sm" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
              <button type="button" className="sm" onClick={() => { setRenaming(false); setName(d.title); setError(null); }}>Cancel</button>
            </span>
          </label>
        </form>
      ) : (
        <Link href={`/docs/${d.id}`} className="card-doc">
          <div className="paper" aria-hidden="true"><span /><span /><span /><span /></div>
          <div className="body">
            <div className="row1">
              <span className="t">{d.title}</span>
              <span className={`tag ${d.mine ? "own" : "sh"}`}>{d.mine ? "Owner" : d.canEdit ? "Can edit" : "View only"}</span>
            </div>
            <p className="snip">{d.snippet || <em className="muted">Empty document</em>}</p>
            <div className="meta">
              <span className={`state ${draft ? "draft" : "done"}`}>
                {draft ? (d.downloadedAt ? "Draft · changed since download" : "Draft") : `Downloaded ${timeAgo(d.downloadedAt!)}`}
              </span>
              <span>Edited {timeAgo(d.updatedAt)}</span>
              <span>{d.words.toLocaleString("en-GB")} words</span>
              {d.mine ? (
                <span>{d.sharedWith.length ? `Shared with ${d.sharedWith.join(", ")}` : "Private"}</span>
              ) : (
                <span>From {d.ownerName}</span>
              )}
            </div>
          </div>
        </Link>
      )}
      {!renaming && (d.canEdit || d.mine) && (
        <div className="cardactions">
          <Link href={`/docs/${d.id}`} className="sm linkbtn">Open</Link>
          {d.canEdit && <button className="sm" onClick={() => setRenaming(true)}>Rename</button>}
          {d.mine && <DeleteButton id={d.id} title={d.title} stay compact />}
        </div>
      )}
    </li>
  );
}
