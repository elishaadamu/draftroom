import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { createDocument, signOut } from "./actions";
import UploadForm from "@/components/UploadForm";

type Row = { id: string; title: string; updated_at: string; owner_id: string; owner: { display_name: string } | null };

function when(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default async function Home() {
  await connection(); // per-user page: render at request time
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");

  const [{ data: me }, { data: docs, error }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).single(),
    supabase
      .from("documents")
      .select("id, title, updated_at, owner_id, owner:profiles!documents_owner_id_fkey(display_name)")
      .order("updated_at", { ascending: false })
      .returns<Row[]>(),
  ]);

  const mine = (docs ?? []).filter((d) => d.owner_id === user.id);
  const shared = (docs ?? []).filter((d) => d.owner_id !== user.id);

  return (
    <div className="shell">
      <header className="top">
        <div className="brand"><i />Draftroom</div>
        <span className="muted">Signed in as {me?.display_name ?? user.email}</span>
        <form action={signOut}><button>Sign out</button></form>
      </header>

      <section className="actions">
        <form action={createDocument}><button className="primary">New document</button></form>
        <UploadForm />
      </section>

      {error && <p className="err">Could not load documents. Refresh to try again.</p>}

      <div className="cols">
        <section>
          <h2>My documents</h2>
          <DocList rows={mine} empty="No documents yet. Create one or import a file." />
        </section>
        <section>
          <h2>Shared with me</h2>
          <DocList rows={shared} empty="Nothing has been shared with you yet." showOwner />
        </section>
      </div>
    </div>
  );
}

function DocList({ rows, empty, showOwner }: { rows: Row[]; empty: string; showOwner?: boolean }) {
  if (!rows.length) return <p className="muted">{empty}</p>;
  return (
    <ul className="docs">
      {rows.map((d) => (
        <li key={d.id}>
          <Link href={`/docs/${d.id}`}>
            <span className="t">{d.title}</span>
            <span className="muted">
              {showOwner ? `${d.owner?.display_name ?? "Unknown"} · ` : ""}
              {when(d.updated_at)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Per-user data: render on every request.
export const instant = false;
