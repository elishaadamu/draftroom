import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import Editor from "@/components/Editor";
import SharePanel, { type Share, type Invite, type Request } from "@/components/SharePanel";
import RequestAccess from "@/components/RequestAccess";
import DeleteButton from "@/components/DeleteButton";
import LogoMark from "@/components/LogoMark";

type Role = "viewer" | "editor";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { supabase } = await getUser();
  // RLS: only people with access get the real title.
  const { data } = await supabase.from("documents").select("title").eq("id", id).maybeSingle();
  return { title: data?.title ?? "Document", robots: { index: false, follow: false } };
}

export default async function DocPage({ params }: { params: Promise<{ id: string }> }) {
  await connection(); // per-user page: render at request time
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();

  const { supabase, user } = await getUser();
  if (!user) redirect(`/login?next=/docs/${id}`);

  // RLS returns nothing if the user is neither owner nor shared with.
  const { data: doc } = await supabase
    .from("documents")
    .select("id, title, content, owner_id, updated_at, downloaded_at, owner:profiles!documents_owner_id_fkey(display_name)")
    .eq("id", id)
    .returns<{ id: string; title: string; content: string; owner_id: string; updated_at: string; downloaded_at: string | null; owner: { display_name: string } | null }[]>()
    .maybeSingle();

  const { data: myRequest } = await supabase
    .from("access_requests")
    .select("status")
    .eq("document_id", id)
    .eq("requester_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!doc) {
    // No access. If the document exists, offer to request access (without revealing its title).
    const { data: exists } = await createAdminClient().from("documents").select("id").eq("id", id).maybeSingle();
    if (!exists) notFound();
    return (
      <div className="shell">
        <Header />
        <RequestAccess docId={id} kind="none" status={myRequest?.status ?? null} email={user.email ?? ""} />
      </div>
    );
  }

  const isOwner = doc.owner_id === user.id;
  let myRole: Role = "editor";
  let shares: Share[] = [];
  let invites: Invite[] = [];
  let requests: Request[] = [];

  if (isOwner) {
    const [s, i, r] = await Promise.all([
      supabase
        .from("document_shares")
        .select("user_id, role, profile:profiles!document_shares_user_id_fkey(display_name, email)")
        .eq("document_id", id)
        .order("created_at")
        .returns<{ user_id: string; role: Role; profile: { display_name: string; email: string } }[]>(),
      supabase.from("document_invites").select("id, email, role").eq("document_id", id).is("accepted_at", null).order("created_at"),
      supabase
        .from("access_requests")
        .select("id, message, created_at, requester:profiles!access_requests_requester_id_fkey(display_name, email)")
        .eq("document_id", id)
        .eq("status", "pending")
        .order("created_at")
        .returns<{ id: string; message: string | null; created_at: string; requester: { display_name: string; email: string } }[]>(),
    ]);
    shares = (s.data ?? []).map((x) => ({ userId: x.user_id, role: x.role, name: x.profile.display_name, email: x.profile.email }));
    invites = (i.data ?? []).map((x) => ({ id: x.id, email: x.email, role: x.role as Role }));
    requests = (r.data ?? []).map((x) => ({ id: x.id, message: x.message, name: x.requester.display_name, email: x.requester.email, createdAt: x.created_at }));
  } else {
    const { data: mine } = await supabase.from("document_shares").select("role").eq("document_id", id).eq("user_id", user.id).maybeSingle();
    myRole = (mine?.role as Role) ?? "viewer";
  }

  const canEdit = isOwner || myRole === "editor";

  return (
    <div className="shell">
      <Header>
        <span className={`badge ${isOwner ? "" : "shared"}`}>
          {isOwner ? "Owner" : myRole === "editor" ? "Can edit" : "View only"}
        </span>
        {isOwner && (
          <>
            <SharePanel docId={doc.id} title={doc.title} shares={shares} invites={invites} requests={requests} />
            <DeleteButton id={doc.id} title={doc.title} />
          </>
        )}
      </Header>
      {!canEdit && <RequestAccess docId={doc.id} kind="viewer" status={myRequest?.status ?? null} email={user.email ?? ""} />}
      <Editor
        id={doc.id}
        initialTitle={doc.title}
        initialContent={doc.content}
        updatedAt={doc.updated_at}
        downloadedAt={doc.downloaded_at}
        isOwner={isOwner}
        canEdit={canEdit}
        ownerName={doc.owner?.display_name ?? "another user"}
        sharedWith={shares.map((s) => `${s.name} (${s.role === "editor" ? "can edit" : "can view"})`)}
      />
    </div>
  );
}

function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="top">
      <Link href="/" className="back" aria-label="Back to all documents">← All documents</Link>
      <Link href="/" className="brand"><LogoMark />Draftroom</Link>
      {children}
    </header>
  );
}

// Per-user data: render on every request.
export const instant = false;
