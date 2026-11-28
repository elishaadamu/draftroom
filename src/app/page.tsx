import type { Metadata } from "next";
import { connection } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { createDocument, signOut } from "./actions";
import UploadForm from "@/components/UploadForm";
import Landing from "@/components/Landing";
import DocBrowser, { type DocCard } from "@/components/DocBrowser";
import PendingRequests, { type PendingRequest } from "@/components/PendingRequests";
import { countWords, htmlToText, initials, snippet } from "@/lib/docStats";
import LogoMark from "@/components/LogoMark";

type Row = {
  id: string;
  title: string;
  content: string;
  updated_at: string;
  downloaded_at: string | null;
  owner_id: string;
  owner: { display_name: string } | null;
  shares: { role: "viewer" | "editor"; user_id: string; profile: { display_name: string } | null }[];
};

export async function generateMetadata(): Promise<Metadata> {
  const { user } = await getUser();
  return user ? { title: "My documents", robots: { index: false, follow: false } } : {};
}

export default async function Home() {
  await connection(); // per-user page: render at request time
  const { supabase, user } = await getUser();
  if (!user) return <Landing />;

  const [{ data: me }, { data: rows, error }, { data: reqRows }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).single(),
    supabase
      .from("documents")
      .select(
        "id, title, content, updated_at, downloaded_at, owner_id, owner:profiles!documents_owner_id_fkey(display_name), shares:document_shares(role, user_id, profile:profiles!document_shares_user_id_fkey(display_name))",
      )
      .order("updated_at", { ascending: false })
      .returns<Row[]>(),
    // RLS: owners see requests on their documents (and people see their own; filtered out below).
    supabase
      .from("access_requests")
      .select("id, document_id, message, created_at, requester_id, document:documents(title), requester:profiles!access_requests_requester_id_fkey(display_name, email)")
      .eq("status", "pending")
      .neq("requester_id", user.id)
      .order("created_at", { ascending: false })
      .returns<{ id: string; document_id: string; message: string | null; created_at: string; requester_id: string; document: { title: string } | null; requester: { display_name: string; email: string } | null }[]>(),
  ]);

  const docs: DocCard[] = (rows ?? []).map((d) => {
    const text = htmlToText(d.content);
    return {
      id: d.id,
      title: d.title,
      snippet: snippet(d.content),
      words: countWords(text),
      updatedAt: d.updated_at,
      downloadedAt: d.downloaded_at,
      mine: d.owner_id === user.id,
      ownerName: d.owner?.display_name ?? "Unknown",
      sharedWith: d.owner_id === user.id ? d.shares.map((s) => s.profile?.display_name ?? "Someone") : [],
      canEdit: d.owner_id === user.id || d.shares.find((s) => s.user_id === user.id)?.role === "editor",
    };
  });

  // Which requesters can already view the document (vs. no access at all).
  const viewerSet = new Set(
    (rows ?? []).flatMap((d) => d.shares.filter((sh) => sh.role === "viewer").map((sh) => `${d.id}:${sh.user_id}`)),
  );
  const requests: PendingRequest[] = (reqRows ?? []).map((r) => ({
    id: r.id,
    documentId: r.document_id,
    title: r.document?.title ?? "Untitled document",
    name: r.requester?.display_name ?? "Someone",
    email: r.requester?.email ?? "",
    message: r.message,
    createdAt: r.created_at,
    currentRole: viewerSet.has(`${r.document_id}:${r.requester_id}`) ? "viewer" : null,
  }));

  const name = me?.display_name ?? user.email ?? "there";
  const mine = docs.filter((d) => d.mine);
  const stats = [
    { label: "My documents", value: mine.length },
    { label: "Shared with me", value: docs.length - mine.length },
    { label: "I've shared", value: mine.filter((d) => d.sharedWith.length).length },
    { label: "Drafts", value: docs.filter((d) => !d.downloadedAt || new Date(d.updatedAt) > new Date(d.downloadedAt)).length },
    { label: "Words written", value: mine.reduce((n, d) => n + d.words, 0).toLocaleString("en-GB") },
  ];

  return (
    <div className="shell">
      <header className="top">
        <div className="brand"><LogoMark />Draftroom</div>
        <div className="me">
          <span className="avatar" aria-hidden="true">{initials(name)}</span>
          <span className="mename">{name}<small>{user.email}</small></span>
        </div>
        <form action={signOut}><button>Sign out</button></form>
      </header>

      <section className="welcome">
        <div>
          <h1>Welcome back, {name.split(" ")[0]}.</h1>
          <p className="muted">Pick up where you left off, start something new, or bring in a file.</p>
        </div>
        <div className="actions">
          <form action={createDocument}><button className="primary big">+ New document</button></form>
          <UploadForm />
        </div>
      </section>

      <PendingRequests requests={requests} />

      <dl className="stats">
        {stats.map((s) => (
          <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>
        ))}
      </dl>

      {error ? (
        <p className="err">Could not load your documents. Refresh the page to try again.</p>
      ) : (
        <DocBrowser docs={docs} />
      )}
    </div>
  );
}

// Per-user data: render on every request.
export const instant = false;
