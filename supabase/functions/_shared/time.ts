// Business-day helpers. Tokens and loyalty use India time (Asia/Kolkata), never
// the server clock, per backend spec §11.1.

export function indiaDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

function indiaClock(now: Date): { day: string; hhmm: string } {
  const day = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
  })
    .format(now)
    .slice(0, 3)
    .toLowerCase();
  const hhmm = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  return { day, hhmm };
}

// order_hours is a free-form jsonb; when it is empty (the default) the outlet is
// always within hours. When present it is keyed by 3-letter weekday
// (mon..sun) with { open: "HH:MM", close: "HH:MM" } or { closed: true }.
export function isWithinOrderHours(orderHours: unknown, now: Date = new Date()): boolean {
  if (!orderHours || typeof orderHours !== "object") return true;
  const config = orderHours as Record<string, unknown>;
  if (Object.keys(config).length === 0) return true;

  const { day, hhmm } = indiaClock(now);
  const today = config[day] as { open?: string; close?: string; closed?: boolean } | undefined;
  if (!today) return true;
  if (today.closed) return false;
  if (today.open && today.close) return hhmm >= today.open && hhmm < today.close;
  return true;
}
