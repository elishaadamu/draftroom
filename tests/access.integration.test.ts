// Checks the sharing rules against a real Supabase project (row level security).
// Runs when .env.local has Supabase keys and the demo accounts are seeded; skipped otherwise.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const PASSWORD = "draftroom-demo";

async function signIn(name: string) {
  const client = createClient(URL!, KEY!, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword({ email: `${name}@draftroom.test`, password: PASSWORD });
  if (error) throw error;
  return { client, id: data.user.id };
}

describe.skipIf(!URL || !KEY)("document access rules", () => {
  let alice: { client: SupabaseClient; id: string };
  let bob: { client: SupabaseClient; id: string };
  let chen: { client: SupabaseClient; id: string };
  let docId: string;

  const canSee = async (c: SupabaseClient) => (await c.from("documents").select("id").eq("id", docId)).data?.length ?? 0;

  beforeAll(async () => {
    [alice, bob, chen] = await Promise.all([signIn("alice"), signIn("bob"), signIn("chen")]);
    const { data, error } = await alice.client
      .from("documents")
      .insert({ owner_id: alice.id, title: "Access test" })
      .select("id")
      .single();
    if (error) throw error;
    docId = data.id;
  });

  afterAll(async () => {
    if (docId) await alice.client.from("documents").delete().eq("id", docId);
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
});
