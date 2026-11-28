"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getUser } from "@/lib/supabase/server";
import { fileToHtml, validateUpload } from "@/lib/importFile";
import { createAdminClient } from "@/lib/supabase/admin";
import { acceptAllInvitesFor, acceptInvite } from "@/lib/invites";
import { appUrl, decisionEmail, emailProblem, requestEmail, sendEmail, shareEmail } from "@/lib/email";

export type ActionResult = { error?: string; ok?: boolean; message?: string };

const email = z.string().trim().toLowerCase().email("Enter a valid email address.");
const title = z.string().trim().min(1, "Title cannot be empty.").max(120, "Title is too long (120 max).");
const docId = z.string().uuid("Invalid document id.");
const role = z.enum(["viewer", "editor"], { message: "Choose view or edit access." });
const inviteToken = z.string().uuid().optional().catch(undefined);
// Only same-site document paths, so the "next" parameter can't redirect elsewhere.
const nextPath = z.string().regex(/^\/docs\/[0-9a-f-]{36}$/i).optional().catch(undefined);

async function requireUser() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

/** Where to go after signing in: the invited document if there is a valid invite, else home. */
async function afterAuth(user: { id: string; email?: string }, token?: string, next?: string): Promise<ActionResult> {
  if (token) {
    const res = await acceptInvite(token, user);
    if ("error" in res) return { error: res.error };
    redirect(`/docs/${res.documentId}`);
  }
  redirect(next ?? "/");
}

export async function signIn(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ email, password: z.string().min(1, "Enter your password."), invite: inviteToken, next: nextPath })
    .safeParse({
      email: form.get("email"),
      password: form.get("password"),
      invite: form.get("invite") || undefined,
      next: form.get("next") || undefined,
    });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { supabase } = await getUser();
  const { data, error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  if (error) return { error: "Wrong email or password." };
  return afterAuth(data.user, parsed.data.invite, parsed.data.next);
}

export async function signUp(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Enter your name.").max(60, "Name is too long."),
      email,
      password: z.string().min(8, "Password must be at least 8 characters.").max(72, "Password is too long."),
      invite: inviteToken,
      next: nextPath,
    })
    .safeParse({
      name: form.get("name"),
      email: form.get("email"),
      password: form.get("password"),
      invite: form.get("invite") || undefined,
      next: form.get("next") || undefined,
    });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, invite, next, ...creds } = parsed.data;

  // Created as confirmed so people can start right away (no email round trip).
  const { error } = await createAdminClient().auth.admin.createUser({
    ...creds,
    email_confirm: true,
    user_metadata: { display_name: name },
  });
  if (error) {
    return { error: /already|registered|exists/i.test(error.message) ? "An account with that email already exists. Sign in instead." : "Could not create the account." };
  }
  const { supabase } = await getUser();
  const { data, error: signInError } = await supabase.auth.signInWithPassword(creds);
  if (signInError) return { error: "Account created, but sign-in failed. Try signing in." };

  await acceptAllInvitesFor(data.user);
  return afterAuth(data.user, invite, next);
}

export async function signOut() {
  const { supabase } = await getUser();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function createDocument() {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("documents")
    .insert({ owner_id: user.id, title: "Untitled document" })
    .select("id")
    .single();
  if (error) throw new Error("Could not create the document.");
  redirect(`/docs/${data.id}`);
}

export async function importDocument(_: ActionResult, form: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  const file = form.get("file");
  if (!(file instanceof File)) return { error: "Choose a file to upload." };
  const invalid = validateUpload(file.name, file.size);
  if (invalid) return { error: invalid };

  let imported;
  try {
    imported = await fileToHtml(file.name, await file.arrayBuffer());
  } catch {
    return { error: "That file could not be read. Is it a valid document?" };
  }
  const { data, error } = await supabase
    .from("documents")
    .insert({ owner_id: user.id, title: imported.title, content: imported.html })
    .select("id")
    .single();
  if (error) return { error: "Could not save the imported document." };
  redirect(`/docs/${data.id}`);
}

export async function saveDocument(id: string, input: { title?: string; content?: string }): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = z
    .object({ id: docId, title: title.optional(), content: z.string().max(1_000_000, "Document is too large.").optional() })
    .safeParse({ id, ...input });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { id: _id, ...patch } = parsed.data;
  // RLS limits this to the owner and people with editor access.
  const { data, error } = await supabase.from("documents").update(patch).eq("id", _id).select("id");
  if (error) return { error: "Save failed. Check your connection and try again." };
  if (!data?.length) return { error: "You don't have edit access to this document anymore." };
  revalidatePath("/");
  return { ok: true };
}

export async function deleteDocument(id: string) {
  await removeDocument(id);
  redirect("/");
}

/** Deletes without leaving the page (used from the home page cards). Owner only, via RLS. */
export async function removeDocument(id: string): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = docId.safeParse(id);
  if (!parsed.success) return { error: "Invalid document." };
  const { data, error } = await supabase.from("documents").delete().eq("id", parsed.data).select("id");
  if (error || !data?.length) return { error: "Only the owner can delete this document." };
  revalidatePath("/");
  return { ok: true };
}

/**
 * Records that the document was downloaded, so it stops showing as a draft.
 * Anyone who can open the document can download it, including viewers, who can't
 * update the row themselves; so check access with RLS first, then write with the service role.
 */
export async function markDownloaded(id: string): Promise<ActionResult & { at?: string }> {
  const { supabase } = await requireUser();
  const parsed = docId.safeParse(id);
  if (!parsed.success) return { error: "Invalid document." };
  const { data: visible } = await supabase.from("documents").select("id").eq("id", parsed.data).maybeSingle();
  if (!visible) return { error: "You don't have access to this document." };
  const at = new Date().toISOString();
  const { error } = await createAdminClient().from("documents").update({ downloaded_at: at }).eq("id", parsed.data);
  if (error) return { error: "Could not record the download." };
  revalidatePath("/");
  return { ok: true, at };
}

/** Loads a document the current user owns, plus the owner's display name. */
async function ownedDoc(id: string) {
  const { supabase, user } = await requireUser();
  const { data: doc } = await supabase.from("documents").select("id, title, owner_id").eq("id", id).maybeSingle();
  if (!doc || doc.owner_id !== user.id) return null;
  const { data: me } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();
  return { supabase, user, doc, ownerName: me?.display_name ?? user.email ?? "Someone" };
}

/**
 * Shares with any email address. Registered users get access straight away;
 * anyone else gets an invite link that asks them to sign up first.
 */
export async function shareDocument(id: string, rawEmail: string, rawRole: string): Promise<ActionResult> {
  const parsed = z.object({ id: docId, email, role }).safeParse({ id, email: rawEmail, role: rawRole });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id: documentId, email: to, role: r } = parsed.data;

  const owned = await ownedDoc(documentId);
  if (!owned) return { error: "Only the owner can share this document." };
  const { supabase, user, doc, ownerName } = owned;
  if (to === user.email?.toLowerCase()) return { error: "You already own this document." };

  const base = await appUrl();
  const { data: person } = await supabase.from("profiles").select("id").eq("email", to).maybeSingle();

  let link: string;
  if (person) {
    const { error } = await supabase
      .from("document_shares")
      .upsert({ document_id: documentId, user_id: person.id, role: r }, { onConflict: "document_id,user_id" });
    if (error) return { error: "Could not share the document." };
    link = `${base}/docs/${documentId}`;
  } else {
    const { data: invite, error } = await supabase
      .from("document_invites")
      .upsert({ document_id: documentId, email: to, role: r, invited_by: user.id }, { onConflict: "document_id,email" })
      .select("token")
      .single();
    if (error || !invite) return { error: "Could not create the invite." };
    link = `${base}/invite/${invite.token}`;
  }

  const mail = shareEmail({ inviter: ownerName, title: doc.title, role: r, url: link, needsAccount: !person });
  const sent = await sendEmail(to, mail.subject, mail.html, mail.text);
  revalidatePath(`/docs/${documentId}`);
  const who = person ? "Shared" : "Invite created";
  return {
    ok: true,
    message: sent.ok
      ? `${who}. We emailed ${to}.`
      : `${who}, but the email could not be sent. ${emailProblem(sent)} Copy this link to them: ${link}`,
  };
}

export async function updateShareRole(id: string, userId: string, rawRole: string): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = z.object({ id: docId, userId: z.string().uuid(), role }).safeParse({ id, userId, role: rawRole });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { data, error } = await supabase
    .from("document_shares")
    .update({ role: parsed.data.role })
    .eq("document_id", parsed.data.id)
    .eq("user_id", parsed.data.userId)
    .select("user_id");
  if (error || !data?.length) return { error: "Could not change access." };
  revalidatePath(`/docs/${id}`);
  return { ok: true };
}

export async function unshareDocument(id: string, userId: string): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("document_shares")
    .delete()
    .eq("document_id", docId.parse(id))
    .eq("user_id", z.string().uuid().parse(userId));
  if (error) return { error: "Could not remove access." };
  revalidatePath(`/docs/${id}`);
  return { ok: true };
}

export async function revokeInvite(id: string, inviteId: string): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("document_invites")
    .delete()
    .eq("document_id", docId.parse(id))
    .eq("id", z.string().uuid().parse(inviteId));
  if (error) return { error: "Could not cancel the invite." };
  revalidatePath(`/docs/${id}`);
  return { ok: true };
}

/** A viewer (or someone with no access) asks the owner for edit access. */
export async function requestAccess(id: string, rawMessage: string): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  const parsed = z
    .object({ id: docId, message: z.string().trim().max(500, "Keep the message under 500 characters.") })
    .safeParse({ id, message: rawMessage ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { error } = await supabase
    .from("access_requests")
    .insert({ document_id: parsed.data.id, requester_id: user.id, message: parsed.data.message || null });
  if (error?.code === "23505") return { ok: true, message: "You've already asked. The owner has been notified." };
  if (error) return { error: "Could not send the request." };

  // The requester may not be able to read the document, so look up owner details with the service role.
  const admin = createAdminClient();
  const { data: doc } = await admin
    .from("documents")
    .select("title, owner:profiles!documents_owner_id_fkey(email)")
    .eq("id", parsed.data.id)
    .returns<{ title: string; owner: { email: string } | null }[]>()
    .single();
  const { data: me } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();
  if (doc?.owner?.email) {
    const mail = requestEmail({
      requester: me?.display_name ?? user.email ?? "Someone",
      requesterEmail: user.email ?? "",
      title: doc.title,
      message: parsed.data.message,
      url: `${await appUrl()}/docs/${parsed.data.id}`,
    });
    await sendEmail(doc.owner.email, mail.subject, mail.html, mail.text);
  }
  revalidatePath(`/docs/${id}`);
  return { ok: true, message: "Request sent. You'll get an email when the owner responds." };
}

export async function decideRequest(id: string, requestId: string, approve: boolean): Promise<ActionResult> {
  const owned = await ownedDoc(docId.parse(id));
  if (!owned) return { error: "Only the owner can respond to requests." };
  const { supabase, doc, ownerName } = owned;

  const { data: req } = await supabase
    .from("access_requests")
    .select("id, requester_id, status, requester:profiles!access_requests_requester_id_fkey(email)")
    .eq("id", z.string().uuid().parse(requestId))
    .eq("document_id", id)
    .returns<{ id: string; requester_id: string; status: string; requester: { email: string } | null }[]>()
    .maybeSingle();
  if (!req || req.status !== "pending") return { error: "That request was already handled." };

  if (approve) {
    const { error } = await supabase
      .from("document_shares")
      .upsert({ document_id: id, user_id: req.requester_id, role: "editor" }, { onConflict: "document_id,user_id" });
    if (error) return { error: "Could not grant access." };
  }
  await supabase
    .from("access_requests")
    .update({ status: approve ? "approved" : "denied", decided_at: new Date().toISOString() })
    .eq("id", req.id);

  if (req.requester?.email) {
    const mail = decisionEmail({ owner: ownerName, title: doc.title, approved: approve, url: `${await appUrl()}/docs/${id}` });
    await sendEmail(req.requester.email, mail.subject, mail.html, mail.text);
  }
  revalidatePath(`/docs/${id}`);
  revalidatePath("/");
  return { ok: true };
}
