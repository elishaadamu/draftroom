import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { acceptInvite, getInvite } from "@/lib/invites";
import { signOut } from "@/app/actions";
import LogoMark from "@/components/LogoMark";

export const metadata: Metadata = {
  title: "You've been invited",
  robots: { index: false, follow: false },
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  const invite = await getInvite(token);

  if (!invite) {
    return (
      <Shell>
        <h1>This invite isn&rsquo;t valid</h1>
        <p className="muted">The link may be mistyped, the invite was cancelled, or the document was deleted. Ask the owner to share it again.</p>
        <Link href="/" className="btn">Go to Draftroom</Link>
      </Shell>
    );
  }

  const { user } = await getUser();
  if (user) {
    const res = await acceptInvite(token, user);
    if ("documentId" in res) redirect(`/docs/${res.documentId}`);
    return (
      <Shell>
        <h1>Wrong account</h1>
        <p>{res.error}</p>
        <p className="muted">You&rsquo;re signed in as {user.email}.</p>
        <form action={signOut}><button className="primary">Sign out and switch account</button></form>
      </Shell>
    );
  }

  // Signed out: send them to sign up, or sign in if this email already has an account.
  const { data: existing } = await createAdminClient().from("profiles").select("id").eq("email", invite.email).maybeSingle();
  const q = new URLSearchParams({ invite: token, email: invite.email });
  if (!existing) q.set("mode", "signup");

  return (
    <Shell>
      <p className="muted">{invite.inviter} invited you to {invite.role === "editor" ? "edit" : "view"}</p>
      <h1>{invite.title}</h1>
      <p>
        {existing
          ? `Sign in as ${invite.email} to open it.`
          : `Create a free account with ${invite.email} to open it. It only takes a minute, and the document opens as soon as you're done.`}
      </p>
      <Link href={`/login?${q}`} className="btn primary">{existing ? "Sign in and open" : "Create account and open"}</Link>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="login">
      <Link href="/" className="brand big"><LogoMark size={44} />Draftroom</Link>
      <div className="card invite">{children}</div>
    </main>
  );
}

// Depends on the URL and session: render on every request.
export const instant = false;
