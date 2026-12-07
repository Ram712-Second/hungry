import type { StaffRole } from "@/types";
import { db } from "@/mock/db";
import { fail, withDelay, withMutation } from "./api";

/**
 * authService — dummy logins. No real tokens, no real credentials.
 * Replaced by Supabase auth later; the pages only ever see a Session.
 */

export interface Session {
  userId: string;
  name: string;
  email: string;
  role: StaffRole;
  businessId: string | null;
}

const SESSION_KEY = "rl.session.v2";

/** DEMO ONLY — dummy passwords keyed by email. Remove with real auth. */
const DUMMY_PASSWORDS: Record<string, string> = {
  "superadmin@rollandload.test": "Super@123",
  "owner@rollandload.test": "Owner@123",
  "kitchen@rollandload.test": "Kitchen@123",
  "sunita@rollandload.test": "Kitchen@123",
  "farhan@rollandload.test": "Kitchen@123",
  "divya@wraprepublic.test": "Owner@123",
  "karan@tacoloco.test": "Owner@123",
};

function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function writeSession(session: Session | null) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore storage errors in the demo */
  }
}

export const authService = {
  async login(email: string, password: string): Promise<Session> {
    const normalized = email.trim().toLowerCase();
    const staff = db.staff.find((s) => s.email.toLowerCase() === normalized);
    const expected = DUMMY_PASSWORDS[normalized];

    await withMutation(null);
    if (!staff || !expected) {
      fail("We couldn't find an account with those details.");
    }
    if (expected !== password) {
      fail("That password doesn't match. Please try again.");
    }
    if (!staff.active) {
      fail("This account has been deactivated. Ask your owner to re-enable it.");
    }

    const session: Session = {
      userId: staff.id,
      name: staff.name,
      email: staff.email,
      role: staff.role,
      businessId: staff.businessId,
    };
    writeSession(session);
    return session;
  },

  async logout(): Promise<void> {
    writeSession(null);
    await withDelay(null, 120);
  },

  currentUser(): Session | null {
    return readSession();
  },
};
