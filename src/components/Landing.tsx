import Link from "next/link";
import { SITE } from "@/lib/site";
import LogoMark from "@/components/LogoMark";

const FEATURES = [
  {
    title: "Write with real formatting",
    body: "Headings, bold, italic, underline, strikethrough, quotes and lists. Keyboard shortcuts work the way you expect.",
    icon: "M4 6h16M4 12h10M4 18h14",
  },
  {
    title: "Bring your existing files",
    body: "Import .txt, .md or .docx files up to 2 MB. Headings, emphasis and lists come through as formatting you can keep editing.",
    icon: "M12 16V4m0 0-4 4m4-4 4 4M4 20h16",
  },
  {
    title: "Share with your team",
    body: "Pick a teammate and they can open and edit the document straight away. Only the owner can share, remove access or delete.",
    icon: "M16 11a4 4 0 1 0-8 0m12 9a8 8 0 0 0-16 0",
  },
  {
    title: "Never lose a change",
    body: "Every edit saves automatically within a second. If the connection drops, your changes wait and retry instead of disappearing.",
    icon: "M5 13l4 4L19 7",
  },
];

const STEPS = [
  { n: "1", title: "Create an account", body: "Name, email and a password. No email confirmation to wait for." },
  { n: "2", title: "Start or import a document", body: "Begin from a blank page, or upload a file you already have." },
  { n: "3", title: "Share it", body: "Choose a teammate. It appears in their “Shared with me” list." },
];

// Structured data so search engines understand what Draftroom is.
const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: SITE.name,
  url: SITE.url,
  description: SITE.description,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: [
    "Rich-text editing with headings, lists and quotes",
    "Import .txt, .md and .docx files",
    "Share with view or edit access",
    "Email invites for people without an account",
    "Request edit access",
    "Autosave",
  ],
};

export default function Landing() {
  return (
    <div className="landing">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }} />
      <header className="lnav">
        <div className="brand"><LogoMark />Draftroom</div>
        <nav aria-label="Main">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <Link href="/login" className="navbtn">Sign in</Link>
        </nav>
      </header>

      <main>
      <section className="hero">
        <div className="herotext">
          <h1>Shared documents for teams that move fast.</h1>
          <p className="lead">
            Draftroom is a lightweight document editor for internal work: write, import, and share in one place,
            without the clutter.
          </p>
          <div className="cta">
            <Link href="/login?mode=signup" className="btn primary">Create a free account</Link>
            <Link href="/login" className="btn">Sign in</Link>
          </div>
        </div>
        <Preview />
      </section>

      <section id="features" className="band">
        <h2 className="sectitle">Everything a team document needs, nothing it doesn&rsquo;t.</h2>
        <div className="features">
          {FEATURES.map((f) => (
            <article key={f.title} className="feature">
              <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
                <path d={f.icon} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="how" className="band dark">
        <h2 className="sectitle">Up and running in a minute.</h2>
        <ol className="steps">
          {STEPS.map((s) => (
            <li key={s.n}>
              <span className="num">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="band">
        <div className="security">
          <div>
            <h2 className="sectitle">Access is checked by the database itself.</h2>
            <p>
              Every request goes through row-level security in Postgres. Even if someone guesses a document link,
              they only see it if they own it or it was shared with them.
            </p>
          </div>
          <ul className="checks">
            <li>Owners control sharing and deletion</li>
            <li>Shared teammates can read and edit</li>
            <li>Ownership can&rsquo;t be transferred by anyone else</li>
            <li>Access can be removed at any time</li>
          </ul>
        </div>
      </section>

      <section className="band final">
        <h2>Start your first document.</h2>
        <Link href="/login?mode=signup" className="btn primary">Create a free account</Link>
      </section>

      </main>

      <footer className="lfoot">
        <div className="brand"><LogoMark />Draftroom</div>
        <span className="muted">A lightweight collaborative editor. Built with Next.js, Supabase and Tiptap.</span>
      </footer>
    </div>
  );
}

/** A static picture of the editor, drawn with HTML so it stays sharp at any size. */
function Preview() {
  return (
    <div className="preview" aria-hidden="true">
      <div className="pv-bar">
        <span className="pv-title">Q3 planning notes</span>
        <span className="pv-avatars"><b>EA</b><b>JO</b></span>
        <span className="pv-saved">All changes saved</span>
      </div>
      <div className="pv-tools">
        <b>B</b><i>I</i><u>U</u><span>H1</span><span>H2</span><span>&bull; List</span><span>1. List</span>
      </div>
      <div className="pv-sheet">
        <h4>Q3 planning notes</h4>
        <p>Goals for the quarter, in order of <strong>priority</strong>:</p>
        <ol>
          <li>Ship the document editor beta</li>
          <li>Import for <em>.md</em> and <em>.docx</em> files</li>
          <li>Simple sharing between teammates</li>
        </ol>
        <p className="pv-cursor">Open questions<span /></p>
      </div>
      <div className="pv-share">
        <span>Shared with</span><strong>Jordan O.</strong><em>Can edit</em>
      </div>
    </div>
  );
}
