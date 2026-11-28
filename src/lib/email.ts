import "server-only";
import nodemailer from "nodemailer";
import { headers } from "next/headers";
import { escapeHtml as esc } from "@/lib/importFile";

export type Role = "viewer" | "editor";

/** Reads an env var, tolerating quotes pasted into a hosting dashboard ("value" or 'value'). */
function env(name: string) {
  return process.env[name]?.trim().replace(/^(["'])(.*)\1$/, "$2").trim() || undefined;
}

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
function getTransport() {
  const user = env("GMAIL_USER");
  const pass = env("GMAIL_APP_PASSWORD")?.replace(/\s+/g, "");
  if (!user || !pass) return null;
  transport ??= nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
  return transport;
}

export type SendResult = { ok: true } | { ok: false; reason: "not-configured" | "auth" | "other" };

/** Base URL for links in emails: APP_URL if set, otherwise the current request's host. */
export async function appUrl() {
  const configured = env("APP_URL");
  if (configured) return configured.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Sends an email. Never throws, so a mail problem never blocks sharing. */
export async function sendEmail(to: string, subject: string, html: string, text: string): Promise<SendResult> {
  const t = getTransport();
  if (!t) {
    console.warn("Email not configured: set GMAIL_USER and GMAIL_APP_PASSWORD. Skipped:", subject);
    return { ok: false, reason: "not-configured" };
  }
  try {
    await t.sendMail({ from: `"Draftroom" <${env("GMAIL_USER")}>`, to, subject, html, text });
    return { ok: true };
  } catch (e) {
    const err = e as Error & { code?: string; responseCode?: number };
    console.error("Email failed:", err.code, err.responseCode, err.message);
    const auth = err.code === "EAUTH" || err.responseCode === 535 || err.responseCode === 534;
    return { ok: false, reason: auth ? "auth" : "other" };
  }
}

export function emailProblem(r: SendResult) {
  if (r.ok) return "";
  return r.reason === "not-configured"
    ? "Email isn't set up on the server (GMAIL_USER / GMAIL_APP_PASSWORD missing)."
    : r.reason === "auth"
      ? "Gmail rejected the login. Check GMAIL_USER and GMAIL_APP_PASSWORD."
      : "The email service had a problem.";
}

const roleText = (r: Role) => (r === "editor" ? "edit" : "view");

/** Logo for emails. Mail apps can't load images from localhost, so use a drawn mark until the site is deployed. */
function brandHtml() {
  const base = env("APP_URL")?.replace(/\/$/, "");
  const mark =
    base && !/localhost|127\.0\.0\.1/.test(base)
      ? `<img src="${esc(base)}/brand/logo-mark.png" width="28" height="28" alt="" style="vertical-align:middle;margin-right:8px;border:0">`
      : `<span style="display:inline-block;width:12px;height:16px;background:#b8f5d0;border:2px solid #111;border-radius:2px;vertical-align:-2px;margin-right:8px"></span>`;
  return `<div style="font-weight:700;font-size:18px;margin-bottom:18px">${mark}Draftroom</div>`;
}

function layout(heading: string, body: string, button: { label: string; url: string }) {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f2;font-family:Inter,Arial,sans-serif;color:#111">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#fff;border:1px solid #e2e2de;border-radius:12px" cellpadding="0" cellspacing="0"><tr><td style="padding:28px">
${brandHtml()}
<h1 style="font-size:22px;line-height:1.25;margin:0 0 12px">${heading}</h1>
<div style="font-size:15px;line-height:1.55;color:#333">${body}</div>
<p style="margin:24px 0 8px"><a href="${esc(button.url)}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">${button.label}</a></p>
<p style="font-size:12px;color:#888;margin:16px 0 0">Or paste this link into your browser:<br>${esc(button.url)}</p>
</td></tr></table></td></tr></table></body></html>`;
}

export function shareEmail(o: { inviter: string; title: string; role: Role; url: string; needsAccount: boolean }) {
  const subject = `${o.inviter} shared "${o.title}" with you`;
  const heading = `${esc(o.inviter)} shared a document with you`;
  const body =
    `<p><strong>${esc(o.title)}</strong></p><p>You can <strong>${roleText(o.role)}</strong> this document.</p>` +
    (o.needsAccount ? `<p>You'll be asked to create a free Draftroom account with this email address first. The document opens as soon as you're done.</p>` : "");
  const label = o.needsAccount ? "Create account and open" : "Open document";
  return {
    subject,
    html: layout(heading, body, { label, url: o.url }),
    text: `${o.inviter} shared "${o.title}" with you (can ${roleText(o.role)}).\n${o.needsAccount ? "Create a Draftroom account with this email to open it.\n" : ""}${o.url}`,
  };
}

export function requestEmail(o: { requester: string; requesterEmail: string; title: string; message?: string | null; url: string }) {
  const subject = `${o.requester} is asking to edit "${o.title}"`;
  const body =
    `<p><strong>${esc(o.requester)}</strong> (${esc(o.requesterEmail)}) is asking for edit access to <strong>${esc(o.title)}</strong>.</p>` +
    (o.message ? `<blockquote style="border-left:3px solid #111;margin:12px 0;padding:4px 12px;color:#444">${esc(o.message)}</blockquote>` : "") +
    `<p>Open the document and click <strong>Share</strong> to approve or decline.</p>`;
  return {
    subject,
    html: layout("New access request", body, { label: "Review request", url: o.url }),
    text: `${o.requester} (${o.requesterEmail}) is asking to edit "${o.title}".${o.message ? `\n"${o.message}"` : ""}\nReview: ${o.url}`,
  };
}

export function decisionEmail(o: { owner: string; title: string; approved: boolean; url: string }) {
  const subject = o.approved ? `You can now edit "${o.title}"` : `Your request for "${o.title}" was declined`;
  const body = o.approved
    ? `<p>${esc(o.owner)} approved your request. You can now edit <strong>${esc(o.title)}</strong>.</p>`
    : `<p>${esc(o.owner)} declined your request to edit <strong>${esc(o.title)}</strong>.</p>`;
  return {
    subject,
    html: layout(o.approved ? "Request approved" : "Request declined", body, { label: "Open document", url: o.url }),
    text: `${subject}\n${o.url}`,
  };
}
