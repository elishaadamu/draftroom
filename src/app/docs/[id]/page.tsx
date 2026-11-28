import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import Editor from "@/components/Editor";
import SharePanel from "@/components/SharePanel";
import { deleteDocument } from "@/app/actions";

export default async function DocPage({ params }: { params: Promise<{ id: string }> }) {
  await connection(); // per-user page: render at request time
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { supabase, user } = await getUser();
  if (!user) redirect("/login");

  // RLS returns nothing if the user is neither owner nor shared with.
  const { data: doc } = await supabase
    .from("documents")
    .select("id, title, content, owner_id, updated_at, owner:profiles!documents_owner_id_fkey(display_name)")
    .eq("id", id)
    .returns<{ id: string; title: string; content: string; owner_id: string; updated_at: string; owner: { display_name: string } | null }[]>()
    .maybeSingle();
  if (!doc) notFound();

  const isOwner = doc.owner_id === user.id;
  let shares: { user_id: string; display_name: string; email: string }[] = [];
  let people: { email: string; display_name: string }[] = [];
  if (isOwner) {
    const { data: all } = await supabase
      .from("profiles")
      .select("email, display_name")
      .neq("id", user.id)
      .order("display_name");
    people = all ?? [];
    const { data } = await supabase
      .from("document_shares")
      .select("user_id, profile:profiles!document_shares_user_id_fkey(display_name, email)")
      .eq("document_id", id)
      .returns<{ user_id: string; profile: { display_name: string; email: string } }[]>();
    shares = (data ?? []).map((s) => ({ user_id: s.user_id, ...s.profile }));
  }

  return (
    <div className="shell">
      <header className="top">
        <Link href="/" className="back" aria-label="Back to all documents">← All documents</Link>
        <Link href="/" className="brand"><i />Draftroom</Link>
        <span className={`badge ${isOwner ? "" : "shared"}`}>
          {isOwner ? "Owner" : `Shared by ${doc.owner?.display_name ?? "another user"}`}
        </span>
        {isOwner && (
          <>
            <SharePanel docId={doc.id} shares={shares} people={people} />
            <form action={deleteDocument.bind(null, doc.id)}><button className="danger">Delete</button></form>
          </>
        )}
      </header>
      <Editor
        id={doc.id}
        initialTitle={doc.title}
        initialContent={doc.content}
        updatedAt={doc.updated_at}
        isOwner={isOwner}
        ownerName={doc.owner?.display_name ?? "another user"}
        sharedWith={shares.map((s) => s.display_name)}
      />
    </div>
  );
}

// Per-user data: render on every request.
export const instant = false;
