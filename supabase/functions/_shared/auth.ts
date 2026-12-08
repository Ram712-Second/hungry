import { createClient } from "npm:@supabase/supabase-js@2";

// Caller identity for the staff Edge Functions (§15.3). The request's own JWT
// is used with the anon key, so RLS and the current_* helpers decide the role —
// the service role is only used afterwards for the actual writes.

export interface Caller {
  userId: string;
  businessId: string | null;
  role: string | null;
}

export async function authenticate(req: Request): Promise<Caller | null> {
  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader) return null;

  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data } = await client.auth.getUser();
  if (!data.user) return null;

  const [{ data: role }, { data: businessId }] = await Promise.all([
    client.rpc("current_app_role"),
    client.rpc("current_business_id"),
  ]);

  return {
    userId: data.user.id,
    businessId: (businessId as string | null) ?? null,
    role: (role as string | null) ?? null,
  };
}
