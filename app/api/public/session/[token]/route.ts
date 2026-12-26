import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { maxFiles, maxFileSize } from "@/lib/validation";

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!token || token.length > 100) return NextResponse.json({ error: "Invalid session link." }, { status: 404, headers: { "Cache-Control": "no-store" } });

  const { data, error } = await supabaseAdmin().from("sessions")
    .select("title,is_active,last_activity_at,cleanup_started_at,deadline_at")
    .eq("public_token", token).maybeSingle();
  if (error || !data) return NextResponse.json({ error: "This session link is invalid." }, { status: 404, headers: { "Cache-Control": "no-store" } });

  const notExpired = new Date(data.last_activity_at).getTime() > Date.now() - 30 * 60_000;
  const isActive = data.is_active && !data.cleanup_started_at && notExpired && !(data.deadline_at && new Date(data.deadline_at).getTime() <= Date.now());
  return NextResponse.json({ title: data.title, isActive, maxFiles: maxFiles(), maxFileMb: maxFileSize() / 1024 / 1024, deadline: data.deadline_at }, { headers: { "Cache-Control": "no-store" } });
}
