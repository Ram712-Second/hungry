import { createClient } from "@supabase/supabase-js";

/**
 * Supabase browser client (backend, phase 1).
 *
 * Uses only the public anon key — row-level security enforces access, so this
 * is safe to ship in the frontend. The service-role key must live only in
 * server-side code (Edge Functions), never here.
 *
 * Until `.env` is filled in, the demo pages keep using the mock services in
 * `src/services`; this client is imported only once services are migrated.
 */
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error(
    "Missing Supabase env vars. Copy `.env.example` to `.env` and set " +
      "VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.",
  );
}

export const supabase = createClient(url, anonKey);
