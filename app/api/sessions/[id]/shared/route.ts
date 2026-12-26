import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { ownedSession } from "@/lib/owner";
import { supabaseAdmin, bucketName } from "@/lib/supabase-admin";
import { maxFileSize, safeFilename, cleanText } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: NextRequest, context: Context) {
  const session = await ownedSession(request, (await context.params).id);
  if (!session) return json({ error: "Session not found." }, 404);
  const { data, error } = await supabaseAdmin().from("shared_files")
    .select("id,original_filename,file_size").eq("session_id", session.id).eq("ready", true).order("created_at");
  return error ? json({ error: "Could not load shared files." }, 500) : json({ files: data, maxFileMb: maxFileSize() / 1024 / 1024 });
}

export async function POST(request: NextRequest, context: Context) {
  const session = await ownedSession(request, (await context.params).id);
  if (!session) return json({ error: "Session not found or expired." }, 404);
  const body = await request.json().catch(() => ({}));
  const name = safeFilename(cleanText(body.filename, 200));
  const size = Number(body.size);
  if (!Number.isSafeInteger(size) || size <= 0) return json({ error: "That file is empty or invalid." }, 400);
  if (size > maxFileSize()) return json({ error: `Each file must be ${maxFileSize() / 1024 / 1024} MB or smaller.` }, 413);

  const db = supabaseAdmin();
  const path = `${session.id}/shared-${randomUUID()}-${name}`;
  // Recording an upload intent lets the existing cleanup worker delete this file.
  const intent = await db.from("upload_intents").insert({ session_id: session.id, storage_path: path, status: "completed", is_resumable: true });
  const row = await db.from("shared_files").insert({ session_id: session.id, original_filename: name, storage_path: path, file_size: size }).select("id").single();
  const signed = await db.storage.from(bucketName()).createSignedUploadUrl(path);
  if (intent.error || row.error || signed.error) return json({ error: "Could not prepare upload." }, 500);
  return json({ fileId: row.data.id, path, bucket: bucketName(), signedToken: signed.data.token });
}

export async function PATCH(request: NextRequest, context: Context) {
  const session = await ownedSession(request, (await context.params).id);
  if (!session) return json({ error: "Session not found or expired." }, 404);
  const body = await request.json().catch(() => ({}));
  const db = supabaseAdmin();
  const { data: file } = await db.from("shared_files").select("id,storage_path")
    .eq("id", cleanText(body.fileId, 50)).eq("session_id", session.id).maybeSingle();
  if (!file) return json({ error: "File not found." }, 404);
  const leaf = file.storage_path.split("/")[1];
  const { data: objects } = await db.storage.from(bucketName()).list(session.id, { search: leaf, limit: 10 });
  if (!objects?.some((o) => o.name === leaf)) return json({ error: "The upload did not reach Storage. Try again." }, 400);
  await db.from("shared_files").update({ ready: true }).eq("id", file.id);
  return json({ ok: true });
}

export async function DELETE(request: NextRequest, context: Context) {
  const session = await ownedSession(request, (await context.params).id);
  if (!session) return json({ error: "Session not found or expired." }, 404);
  const db = supabaseAdmin();
  const { data: file } = await db.from("shared_files").select("id,storage_path")
    .eq("id", request.nextUrl.searchParams.get("fileId") ?? "").eq("session_id", session.id).maybeSingle();
  if (!file) return json({ error: "File not found." }, 404);
  const { error } = await db.storage.from(bucketName()).remove([file.storage_path]);
  if (error) return json({ error: "Could not remove the file." }, 500);
  await db.from("shared_files").delete().eq("id", file.id);
  return json({ ok: true });
}
