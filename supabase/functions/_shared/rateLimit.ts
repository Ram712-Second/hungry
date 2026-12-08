import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// Best-effort fixed-window rate limit backed by the rate_limits table (migration
// 012) so the window survives across edge isolates. Fails open on a database
// error so a limiter outage never takes the app down.

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("cf-connecting-ip") ?? req.headers.get("x-real-ip") ?? "unknown";
}

/** Returns true when the caller has exceeded the limit and should be blocked. */
export async function isRateLimited(
  supabase: SupabaseClient,
  req: Request,
  bucket: string,
  limit = 10,
  windowSeconds = 60,
): Promise<boolean> {
  const key = `${bucket}:${clientIp(req)}`;
  const { data, error } = await supabase.rpc("hit_rate_limit", {
    p_key: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate_limit_error", error.message);
    return false; // fail open
  }
  return data !== true; // hit_rate_limit returns true while still allowed
}
