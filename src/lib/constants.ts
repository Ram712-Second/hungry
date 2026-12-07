/**
 * Brand + demo constants (section 3 & 13).
 * Everything here is dummy and must be removed before launch.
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

/** DEMO ONLY — remove the demo box and these credentials before launch. */
export const DEMO_CREDENTIALS = [
  {
    role: "Superadmin",
    email: "superadmin@rollandload.test",
    password: "Super@123",
    landsOn: "/super",
  },
  {
    role: "Owner",
    email: "owner@rollandload.test",
    password: "Owner@123",
    landsOn: "/admin",
  },
  {
    role: "Kitchen staff",
    email: "kitchen@rollandload.test",
    password: "Kitchen@123",
    landsOn: "/kitchen",
  },
] as const;

/** DEMO ONLY — dummy OTP accepted for any phone number. */
export const DUMMY_OTP = "123456";

/** DEMO ONLY — dummy customer phone fixtures. */
export const DEMO_PHONES = [
  { phone: "9000000001", situation: "New customer, 0 of 7" },
  { phone: "9876543210", situation: "5 of 7 stamps, no reward yet" },
  { phone: "9123456780", situation: "Has 1 free shawarma reward (expires in 40 days)" },
] as const;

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
