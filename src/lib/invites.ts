import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type InviteInfo = {
  documentId: string;
  email: string;
  role: "viewer" | "editor";
  title: string;
  inviter: string;
  accepted: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Looks up an invite by its email-link token. Uses the service role: the visitor may not be signed in yet. */
export async function getInvite(token: string): Promise<InviteInfo | null> {
  if (!UUID.test(token)) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from("document_invites")
    .select("document_id, email, role, accepted_at, document:documents(title), inviter:profiles!document_invites_invited_by_fkey(display_name)")
    .eq("token", token)
    .returns<{ document_id: string; email: string; role: "viewer" | "editor"; accepted_at: string | null; document: { title: string } | null; inviter: { display_name: string } | null }[]>()
    .maybeSingle();
  if (!data || !data.document) return null;
  return {
    documentId: data.document_id,
    email: data.email,
    role: data.role,
    title: data.document.title,
    inviter: data.inviter?.display_name ?? "Someone",
    accepted: !!data.accepted_at,
  };
}

/**
 * Turns an invite into a real share for this user. Only works when the signed-in
 * email matches the invited email, so a forwarded link can't be used by someone else.
 */
export async function acceptInvite(token: string, user: { id: string; email?: string }) {
  const invite = await getInvite(token);
  if (!invite) return { error: "This invite link is invalid or the document was deleted." } as const;
  if (invite.email !== user.email?.toLowerCase()) {
    return { error: `This invite was sent to ${invite.email}. Sign in with that email to open it.` } as const;
  }
  const admin = createAdminClient();
  if (!invite.accepted) {
    const { error } = await admin
      .from("document_shares")
      .upsert({ document_id: invite.documentId, user_id: user.id, role: invite.role }, { onConflict: "document_id,user_id" });
    if (error) return { error: "Could not open the shared document. Try the link again." } as const;
    await admin.from("document_invites").update({ accepted_at: new Date().toISOString() }).eq("token", token);
  }
  return { documentId: invite.documentId } as const;
}

/** On sign-up, accept every pending invite sent to this email (even without clicking the link). */
export async function acceptAllInvitesFor(user: { id: string; email?: string }) {
  if (!user.email) return;
  const admin = createAdminClient();
  const { data } = await admin
    .from("document_invites")
    .select("token")
    .eq("email", user.email.toLowerCase())
    .is("accepted_at", null);
  for (const row of data ?? []) await acceptInvite(row.token, user);
}
