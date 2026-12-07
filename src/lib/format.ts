/**
 * Single money formatter for the whole app (section 2).
 * Money is always stored as an integer number of paise.
 */
export function formatINR(paise: number): string {
  const safe = Number.isFinite(paise) ? paise : 0;
  const rupees = safe / 100;
  const hasFraction = Math.round(safe) % 100 !== 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rupees);
}

/** Plain rupee number without the symbol, e.g. "1,20,000". */
export function formatRupees(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format((paise ?? 0) / 100);
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

/** Compact currency for stat cards: ₹1.2L, ₹45k. */
export function formatINRCompact(paise: number): string {
  const rupees = Math.round((paise ?? 0) / 100);
  if (Math.abs(rupees) >= 10000000) return `₹${(rupees / 10000000).toFixed(2)}Cr`;
  if (Math.abs(rupees) >= 100000) return `₹${(rupees / 100000).toFixed(2)}L`;
  if (Math.abs(rupees) >= 1000) return `₹${(rupees / 1000).toFixed(1)}k`;
  return `₹${rupees}`;
}
