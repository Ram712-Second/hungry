// CORS for the public customer Edge Functions.
//
// Set ALLOWED_ORIGINS (comma separated, e.g. "https://hungry-gray.vercel.app")
// as a function secret to lock this to your own domain. When it is unset the
// function falls back to "*" so local development on any port still works.

const configured = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

export function corsHeaders(origin: string | null): Record<string, string> {
  let allowOrigin = "*";
  if (configured.length > 0) {
    allowOrigin = origin && configured.includes(origin) ? origin : configured[0];
  }
  return {
    "access-control-allow-origin": allowOrigin,
    "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
    "access-control-allow-methods": "POST, OPTIONS",
    "vary": "Origin",
  };
}

/** Returns a preflight response for OPTIONS, otherwise null. */
export function preflight(req: Request): Response | null {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(req.headers.get("origin")) });
  }
  return null;
}
