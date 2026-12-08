// One-time-code helpers for the optional "OTP on redeem" flow (backend spec
// §15.1). Codes are stored only as a SHA-256 hash; the plaintext never touches
// the database or the logs.
//
// SMS delivery is intentionally pluggable. Set TWILIO_ACCOUNT_SID,
// TWILIO_AUTH_TOKEN and TWILIO_FROM to send real messages. For local testing,
// set OTP_DEV_CODE to a fixed 6 digit code and the function will accept that
// instead of sending an SMS (the code is echoed back only in that mode).

export async function hashOtp(code: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomOtp(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String(bytes[0] % 1_000_000).padStart(6, "0");
}

export function devOtp(): string | null {
  const value = (Deno.env.get("OTP_DEV_CODE") ?? "").trim();
  return /^[0-9]{6}$/.test(value) ? value : null;
}

/** Sends an SMS through Twilio. Returns false when Twilio is not configured. */
export async function sendSms(phone: string, message: string): Promise<{ ok: boolean; configured: boolean }> {
  const sid = Deno.env.get("TWILIO_ACCOUNT_SID");
  const token = Deno.env.get("TWILIO_AUTH_TOKEN");
  const from = Deno.env.get("TWILIO_FROM");
  if (!sid || !token || !from) return { ok: false, configured: false };

  const body = new URLSearchParams({
    To: `+91${phone}`,
    From: from,
    Body: message,
  });

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
    {
      method: "POST",
      headers: {
        authorization: `Basic ${btoa(`${sid}:${token}`)}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body,
    },
  );

  if (!response.ok) {
    console.error("twilio_send_failed", response.status);
  }
  return { ok: response.ok, configured: true };
}
