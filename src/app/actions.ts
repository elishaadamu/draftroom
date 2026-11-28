"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getUser } from "@/lib/supabase/server";
import { fileToHtml, validateUpload } from "@/lib/importFile";
import { createAdminClient } from "@/lib/supabase/admin";

export type ActionResult = { error?: string; ok?: boolean };

const email = z.string().trim().toLowerCase().email("Enter a valid email address.");
const title = z.string().trim().min(1, "Title cannot be empty.").max(120, "Title is too long (120 max).");
const docId = z.string().uuid("Invalid document id.");

async function requireUser() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

export async function signIn(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ email, password: z.string().min(1, "Enter your password.") })
    .safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { supabase } = await getUser();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Wrong email or password." };
  redirect("/");
}

export async function signUp(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Enter your name.").max(60, "Name is too long."),
      email,
      password: z.string().min(8, "Password must be at least 8 characters.").max(72, "Password is too long."),
    })
    .safeParse({ name: form.get("name"), email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, ...creds } = parsed.data;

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
  const { error: signInError } = await supabase.auth.signInWithPassword(creds);
  if (signInError) return { error: "Account created, but sign-in failed. Try signing in." };
  redirect("/");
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
  // RLS limits this to documents the user owns or that are shared with them.
  const { data, error } = await supabase.from("documents").update(patch).eq("id", _id).select("id");
  if (error) return { error: "Save failed. Check your connection and try again." };
  if (!data?.length) return { error: "You no longer have access to this document." };
  revalidatePath("/");
  return { ok: true };
}

export async function deleteDocument(id: string) {
  const { supabase } = await requireUser();
  await supabase.from("documents").delete().eq("id", docId.parse(id));
  revalidatePath("/");
  redirect("/");
}

export async function shareDocument(id: string, rawEmail: string): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  const parsed = z.object({ id: docId, email }).safeParse({ id, email: rawEmail });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { data: doc } = await supabase.from("documents").select("owner_id").eq("id", parsed.data.id).single();
  if (!doc || doc.owner_id !== user.id) return { error: "Only the owner can share this document." };

  const { data: person } = await supabase.from("profiles").select("id").eq("email", parsed.data.email).maybeSingle();
  if (!person) return { error: "No user with that email." };
  if (person.id === user.id) return { error: "You already own this document." };

  const { error } = await supabase.from("document_shares").insert({ document_id: parsed.data.id, user_id: person.id });
  if (error?.code === "23505") return { error: "Already shared with that person." };
  if (error) return { error: "Could not share the document." };
  revalidatePath(`/docs/${parsed.data.id}`);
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
