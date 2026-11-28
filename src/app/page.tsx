import type { Metadata } from "next";
import { connection } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { createDocument, signOut } from "./actions";
import UploadForm from "@/components/UploadForm";
import Landing from "@/components/Landing";
import DocBrowser, { type DocCard } from "@/components/DocBrowser";
import { countWords, htmlToText, initials, snippet } from "@/lib/docStats";
import LogoMark from "@/components/LogoMark";

type Row = {
  id: string;
  title: string;
  content: string;
  updated_at: string;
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

  const [{ data: me }, { data: rows, error }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).single(),
    supabase
      .from("documents")
      .select(
        "id, title, content, updated_at, owner_id, owner:profiles!documents_owner_id_fkey(display_name), shares:document_shares(role, user_id, profile:profiles!document_shares_user_id_fkey(display_name))",
      )
      .order("updated_at", { ascending: false })
      .returns<Row[]>(),
  ]);

  const docs: DocCard[] = (rows ?? []).map((d) => {
    const text = htmlToText(d.content);
    return {
      id: d.id,
      title: d.title,
      snippet: snippet(d.content),
      words: countWords(text),
      updatedAt: d.updated_at,
      mine: d.owner_id === user.id,
      ownerName: d.owner?.display_name ?? "Unknown",
      sharedWith: d.owner_id === user.id ? d.shares.map((s) => s.profile?.display_name ?? "Someone") : [],
      canEdit: d.owner_id === user.id || d.shares.find((s) => s.user_id === user.id)?.role === "editor",
    };
  });

  const name = me?.display_name ?? user.email ?? "there";
  const mine = docs.filter((d) => d.mine);
  const stats = [
    { label: "My documents", value: mine.length },
    { label: "Shared with me", value: docs.length - mine.length },
    { label: "I've shared", value: mine.filter((d) => d.sharedWith.length).length },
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
