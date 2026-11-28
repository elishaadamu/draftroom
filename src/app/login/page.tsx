import type { Metadata } from "next";
import { connection } from "next/server";
import LoginForm from "@/components/LoginForm";
import { getInvite } from "@/lib/invites";

export const metadata: Metadata = {
  title: "Sign in or create an account",
  description: "Sign in to Draftroom, or create a free account to write, import and share documents with your team.",
  alternates: { canonical: "/login" },
};

type Search = { mode?: string; invite?: string; email?: string; next?: string };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Search> }) {
  await connection(); // reads invite details from the URL: render per request
  const { mode, invite, email, next } = await searchParams;
  // Only accept a real invite, and use its email (not whatever is in the URL).
  const inv = invite ? await getInvite(invite) : null;
  return (
    <LoginForm
      initialMode={mode === "signup" ? "up" : "in"}
      invite={inv ? { token: invite!, email: inv.email, title: inv.title, inviter: inv.inviter } : null}
      defaultEmail={inv?.email ?? email ?? ""}
      next={next && /^\/docs\/[0-9a-f-]{36}$/i.test(next) ? next : undefined}
    />
  );
}

// Depends on the URL and session: render on every request.
export const instant = false;
