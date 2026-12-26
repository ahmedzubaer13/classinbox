import { supabaseAdmin } from "@/lib/supabase-admin";

export async function sharedSession(token: string) {
  const { data } = await supabaseAdmin().from("sessions")
    .select("id,title,deadline_at").eq("share_token", token)
    .is("cleanup_started_at", null)
    .gt("last_activity_at", new Date(Date.now() - 30 * 60_000).toISOString())
    .maybeSingle();
  return data;
}
