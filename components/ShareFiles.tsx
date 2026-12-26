"use client";
import { useCallback, useEffect, useState } from "react";
import * as tus from "tus-js-client";
import QRCode from "qrcode";
import { Copy, Trash2 } from "lucide-react";
import { formatBytes } from "@/lib/types";

type Shared = { id: string; original_filename: string; file_size: number };

export default function ShareFiles({ sessionId, shareToken }: { sessionId: string; shareToken: string }) {
  const [files, setFiles] = useState<Shared[]>([]);
  const [qr, setQr] = useState("");
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState("");
  const [maxMb, setMaxMb] = useState(50);
  const [busy, setBusy] = useState(false);
  const api = `/api/sessions/${sessionId}/shared`;

  const load = useCallback(async () => {
    const res = await fetch(api, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setFiles(data.files);
    setMaxMb(data.maxFileMb || 50);
  }, [api]);

  useEffect(() => {
    const link = `${window.location.origin}/f/${shareToken}`;
    setUrl(link);
    void QRCode.toDataURL(link, { width: 480, margin: 2, color: { dark: "#19372b", light: "#ffffff" } }).then(setQr);
    void load();
  }, [shareToken, load]);

  async function send(file: File) {
    const res = await fetch(api, { method: "POST", body: JSON.stringify({ filename: file.name, size: file.size }) });
    const init = await res.json();
    if (!res.ok) throw new Error(init.error);
    const origin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin;
    await new Promise<void>((resolve, reject) => new tus.Upload(file, {
      endpoint: `${origin}/storage/v1/upload/resumable/sign`,
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, "x-signature": init.signedToken },
      metadata: { bucketName: init.bucket, objectName: init.path, contentType: file.type || "application/octet-stream" },
      chunkSize: 6 * 1024 * 1024, uploadDataDuringCreation: true, storeFingerprintForResuming: false,
      retryDelays: [0, 2000, 5000, 10000],
      onProgress: (sent, total) => setStatus(`Uploading ${file.name}: ${Math.round((sent / total) * 100)}%`),
      onError: () => reject(new Error(`Could not upload ${file.name}. Check your connection and try again.`)),
      onSuccess: () => resolve(),
    }).start());
    const done = await fetch(api, { method: "PATCH", body: JSON.stringify({ fileId: init.fileId }) });
    if (!done.ok) throw new Error((await done.json()).error);
  }

  async function addFiles(list: FileList) {
    setBusy(true);
    try {
      for (const file of Array.from(list)) { await send(file); await load(); }
      setStatus("");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Upload failed."); }
    setBusy(false);
  }

  async function remove(id: string) {
    const res = await fetch(`${api}?fileId=${id}`, { method: "DELETE" });
    if (!res.ok) setStatus("Could not remove the file.");
    await load();
  }

  return (
    <section className="session-detail">
      <div className="panel qr-panel">
        <h2 className="panel-title">Student download QR</h2>
        {qr && <img src={qr} alt="QR code for downloading shared files"/>}
        <p className="small muted">Students scan this to get your files.</p>
        <button className="button button-secondary button-small" onClick={() => void navigator.clipboard.writeText(url)}><Copy size={13}/> Copy link</button>
      </div>
      <div className="panel">
        <h2 className="panel-title">Send files to students</h2>
        <label className="dropzone" style={{ display: "block", marginTop: 0 }}>
          <span className="small muted">Up to {maxMb} MB per file</span><br/>
          <input type="file" multiple disabled={busy} onChange={(e) => { if (e.target.files?.length) void addFiles(e.target.files); e.target.value = ""; }}/>
        </label>
        {status && <p className="small" role="status">{status}</p>}
        {files.length ? <div className="submission-list">{files.map((f) => <div className="submission-row" key={f.id}>
          <div><strong>{f.original_filename}</strong><small>{formatBytes(Number(f.file_size))}</small></div>
          <button className="button button-secondary button-small" onClick={() => void remove(f.id)}><Trash2 size={13}/> Remove</button>
        </div>)}</div> : <div className="empty">Nothing shared yet. Choose a file and it appears behind the QR code.</div>}
      </div>
    </section>
  );
}
