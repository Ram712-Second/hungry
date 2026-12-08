import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

// Service-role client: bypasses RLS. It only ever runs inside an Edge Function,
// never in the browser. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided
// to deployed functions by default.
export function adminClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("missing_supabase_env");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
