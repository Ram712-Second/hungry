// Shared JSON response helpers for the public customer Edge Functions.
// Failures use one shape: { error: { code, message } }.

const ERROR_STATUS: Record<string, number> = {
  invalid_input: 400,
  invalid_phone: 400,
  invalid_outlet_slug: 400,
  outlet_not_found: 404,
  outlet_closed: 409,
  item_unavailable: 409,
  reward_invalid: 409,
  order_not_found: 404,
  rate_limited: 429,
  method_not_allowed: 405,
  server_error: 500,
  amount_mismatch: 409,
  amount_too_small: 400,
  otp_required: 409,
  otp_invalid: 400,
  otp_unavailable: 503,
  sms_failed: 502,
  not_authorised: 403,
  slug_taken: 409,
  email_in_use: 409,
  nothing_to_refund: 409,
  refund_failed: 502,
  payment_not_configured: 503,
  invalid_signature: 400,
  invalid_keys: 400,
};

export function json(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

export function jsonError(
  code: string,
  message: string,
  headers: Record<string, string> = {},
  status?: number,
): Response {
  const resolved = status ?? ERROR_STATUS[code] ?? 400;
  return json({ error: { code, message } }, resolved, headers);
}
