import { Inbox, FileDown } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { sharedSession } from "@/lib/shared";
import { formatBytes } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SharedFilesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const session = await sharedSession(token);
  const { data: files } = session
    ? await supabaseAdmin().from("shared_files").select("id,original_filename,file_size").eq("session_id", session.id).eq("ready", true).order("created_at")
    : { data: null };
  return (
    <main className="student-page">
      <div className="brand" style={{ justifyContent: "center" }}><span className="brand-mark"><Inbox size={21}/></span>ClassInbox</div>
      <section className="student-card">
        <h1>{session?.title ?? "Link unavailable"}</h1>
        <p>{session ? "Files from your teacher. Download them soon, as they are removed when the session expires." : "This link has expired or is invalid. Ask your teacher for a new one."}</p>
        {session && (files?.length ? <div className="submission-list">{files.map((f) => <div className="submission-row" key={f.id}>
          <div><strong>{f.original_filename}</strong><small>{formatBytes(Number(f.file_size))}</small></div>
          <a className="button button-dark button-small" href={`/api/shared/${token}/${f.id}`}><FileDown size={14}/> Download</a>
        </div>)}</div> : <div className="empty">No files yet. Reload this page in a moment.</div>)}
      </section>
    </main>
  );
}
