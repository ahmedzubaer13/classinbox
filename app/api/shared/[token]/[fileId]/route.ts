import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin, bucketName } from "@/lib/supabase-admin";
import { sharedSession } from "@/lib/shared";

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string; fileId: string }> }) {
  const { token, fileId } = await context.params;
  const session = await sharedSession(token);
  const db = supabaseAdmin();
  const { data: file } = session
    ? await db.from("shared_files").select("storage_path,original_filename").eq("id", fileId).eq("session_id", session.id).eq("ready", true).maybeSingle()
    : { data: null };
  if (!file) return NextResponse.json({ error: "This file is no longer available." }, { status: 404 });
  const { data, error } = await db.storage.from(bucketName()).createSignedUrl(file.storage_path, 60, { download: file.original_filename });
  if (error || !data) return NextResponse.json({ error: "Could not create download link." }, { status: 500 });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
