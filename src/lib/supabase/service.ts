import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Bypasses RLS. Only for the email outbox and cron — never for user-driven reads. */
export function createServiceClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
