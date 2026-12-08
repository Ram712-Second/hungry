/**
 * Brand tokens and safe, non-secret app constants.
 * Staff credentials and customer OTPs are never stored in the frontend.
 */

export const BRAND = {
  name: "Roll & Load",
  tagline: "Shawarma · Loaded fries",
  slug: "roll-and-load",
  primary: "#F26B1D",
  accentYellow: "#FFD23F",
  deepRed: "#B5231A",
  darkBrown: "#1F1A17",
  cream: "#FFF3DC",
} as const;

/** Role → landing page after sign-in. */
export const ROLE_HOME: Record<string, string> = {
  superadmin: "/super",
  owner: "/admin",
  staff: "/kitchen",
};

export const LOYALTY_LIMITS = {
  targetMin: 2,
  targetMax: 50,
  dailyCapMin: 1,
  dailyCapMax: 10,
  rewardExpiryMin: 1,
  rewardExpiryMax: 365,
  defaults: {
    target: 7,
    dailyCap: 2,
    rewardExpiryDays: 60,
  },
} as const;
