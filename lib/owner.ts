import type { NextRequest } from "next/server";
import { readCreatorSecret, ownerHashForSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

/** Returns the session only if this browser owns it and it is still alive. Also records activity. */
export async function ownedSession(request: NextRequest, id: string) {
  const secret = readCreatorSecret(request);
  if (!secret) return null;
  const { data } = await supabaseAdmin().from("sessions")
    .update({ last_activity_at: new Date().toISOString() })
    .eq("id", id).eq("owner_key_hash", ownerHashForSession(secret, id))
    .is("cleanup_started_at", null)
    .gt("last_activity_at", new Date(Date.now() - 30 * 60_000).toISOString())
    .select("id").maybeSingle();
  return data;
}
