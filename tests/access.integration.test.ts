// Checks the sharing rules against a real Supabase project (row level security).
// Creates three throwaway users with the service role key, and deletes them afterwards.
// Runs when .env.local has the Supabase keys; skipped otherwise.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const PASSWORD = `test-${crypto.randomUUID()}`;
const RUN = Date.now();
const createdIds: string[] = [];

async function makeUser(name: string) {
  const admin = createClient(URL!, SERVICE!, { auth: { persistSession: false } });
  const email = `${name}-${RUN}@access-test.invalid`;
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { display_name: `Test ${name}` },
  });
  if (createError) throw createError;
  createdIds.push(created.user.id);

  const client = createClient(URL!, KEY!, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return { client, id: data.user.id };
}

describe.skipIf(!URL || !KEY || !SERVICE)("document access rules", () => {
  let alice: { client: SupabaseClient; id: string };
  let bob: { client: SupabaseClient; id: string };
  let chen: { client: SupabaseClient; id: string };
  let docId: string;

  const canSee = async (c: SupabaseClient) => (await c.from("documents").select("id").eq("id", docId)).data?.length ?? 0;

  beforeAll(async () => {
    [alice, bob, chen] = await Promise.all([makeUser("alice"), makeUser("bob"), makeUser("chen")]);
    const { data, error } = await alice.client
      .from("documents")
      .insert({ owner_id: alice.id, title: "Access test" })
      .select("id")
      .single();
    if (error) throw error;
    docId = data.id;
  });

  afterAll(async () => {
    // Deleting the users also deletes their documents and shares (cascade).
    const admin = createClient(URL!, SERVICE!, { auth: { persistSession: false } });
    await Promise.all(createdIds.map((id) => admin.auth.admin.deleteUser(id)));
  });

  it("hides a document from others until it is shared", async () => {
    expect(await canSee(alice.client)).toBe(1);
    expect(await canSee(bob.client)).toBe(0);
  });

  it("does not let a non-owner share it", async () => {
    const { error } = await bob.client.from("document_shares").insert({ document_id: docId, user_id: bob.id });
    expect(error).not.toBeNull();
  });

  it("gives access only to the person it is shared with", async () => {
    const { error } = await alice.client.from("document_shares").insert({ document_id: docId, user_id: bob.id });
    expect(error).toBeNull();
    expect(await canSee(bob.client)).toBe(1);
    expect(await canSee(chen.client)).toBe(0);
  });

  it("lets the shared user edit but not take ownership or delete", async () => {
    const edit = await bob.client.from("documents").update({ content: "<p>edited by Bob</p>" }).eq("id", docId).select("id");
    expect(edit.data).toHaveLength(1);

    const steal = await bob.client.from("documents").update({ owner_id: bob.id }).eq("id", docId);
    expect(steal.error).not.toBeNull();

    const del = await bob.client.from("documents").delete().eq("id", docId).select("id");
    expect(del.data ?? []).toHaveLength(0);
    expect(await canSee(alice.client)).toBe(1);
  });

  it("removes access when the owner unshares", async () => {
    await alice.client.from("document_shares").delete().eq("document_id", docId).eq("user_id", bob.id);
    expect(await canSee(bob.client)).toBe(0);
  });

  it("lets a viewer read but not edit", async () => {
    await alice.client.from("document_shares").insert({ document_id: docId, user_id: chen.id, role: "viewer" });
    expect(await canSee(chen.client)).toBe(1);
    const edit = await chen.client.from("documents").update({ content: "<p>viewer edit</p>" }).eq("id", docId).select("id");
    expect(edit.data ?? []).toHaveLength(0);
  });

  it("does not let a viewer upgrade their own role", async () => {
    const up = await chen.client.from("document_shares").update({ role: "editor" }).eq("document_id", docId).eq("user_id", chen.id).select("role");
    expect(up.data ?? []).toHaveLength(0);
  });

  it("lets a viewer request edit access, once, and only the owner sees it", async () => {
    const first = await chen.client.from("access_requests").insert({ document_id: docId, requester_id: chen.id });
    expect(first.error).toBeNull();
    const dup = await chen.client.from("access_requests").insert({ document_id: docId, requester_id: chen.id });
    expect(dup.error?.code).toBe("23505");

    const asOwner = await alice.client.from("access_requests").select("id").eq("document_id", docId);
    expect(asOwner.data).toHaveLength(1);
    const asOther = await bob.client.from("access_requests").select("id").eq("document_id", docId);
    expect(asOther.data ?? []).toHaveLength(0);
  });

  it("does not let a requester approve their own request", async () => {
    const res = await chen.client.from("access_requests").update({ status: "approved" }).eq("document_id", docId).select("id");
    expect(res.data ?? []).toHaveLength(0);
  });

  it("keeps email invites visible to the owner only", async () => {
    const add = await alice.client
      .from("document_invites")
      .insert({ document_id: docId, email: `new-${RUN}@access-test.invalid`, role: "viewer", invited_by: alice.id });
    expect(add.error).toBeNull();
    expect((await alice.client.from("document_invites").select("token").eq("document_id", docId)).data).toHaveLength(1);
    expect((await chen.client.from("document_invites").select("token").eq("document_id", docId)).data ?? []).toHaveLength(0);
    const forged = await bob.client
      .from("document_invites")
      .insert({ document_id: docId, email: `x-${RUN}@access-test.invalid`, invited_by: bob.id });
    expect(forged.error).not.toBeNull();
  });

  it("does not count a download as an edit, but does count a rename", async () => {
    const admin = createClient(URL!, SERVICE!, { auth: { persistSession: false } });
    const before = (await admin.from("documents").select("updated_at").eq("id", docId).single()).data!.updated_at;
    await admin.from("documents").update({ downloaded_at: new Date().toISOString() }).eq("id", docId);
    const afterDownload = (await admin.from("documents").select("updated_at").eq("id", docId).single()).data!.updated_at;
    expect(afterDownload).toBe(before);

    await alice.client.from("documents").update({ title: "Renamed" }).eq("id", docId);
    const afterRename = (await admin.from("documents").select("updated_at").eq("id", docId).single()).data!.updated_at;
    expect(new Date(afterRename) > new Date(before)).toBe(true);
  });
});
