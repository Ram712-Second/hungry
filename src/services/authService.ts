import type { StaffRole } from "@/types";
import { supabase } from "@/lib/supabase";

/**
 * authService — real Supabase Auth (section 20).
 *
 * Sign in / sign out happen against Supabase; the role and business come from
 * the matching `profiles` row. The pages only ever see a Session, exactly as
 * before. `currentUser()` stays synchronous by reading a small module cache
 * that `restore()` fills during app start.
 */

export interface Session {
  userId: string;
  name: string;
  email: string;
  role: StaffRole;
  businessId: string | null;
}

interface ProfileRow {
  role: StaffRole;
  business_id: string | null;
  full_name: string | null;
  email: string | null;
  is_active: boolean;
}

let cached: Session | null = null;

async function buildSession(userId: string, fallbackEmail: string): Promise<Session> {
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, business_id, full_name, email, is_active")
    .eq("id", userId)
    .maybeSingle<ProfileRow>();
  if (error) throw new Error(error.message);
  if (!profile) {
    throw new Error("Your account isn't set up yet. Please ask your admin to add you.");
  }
  if (!profile.is_active) {
    throw new Error("This account has been deactivated. Ask your owner to re-enable it.");
  }

  const email = profile.email ?? fallbackEmail;
  return {
    userId,
    name: profile.full_name?.trim() || email.split("@")[0] || "User",
    email,
    role: profile.role,
    businessId: profile.business_id,
  };
}

function authMessage(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login")) return "We couldn't find an account with those details.";
  if (lower.includes("email not confirmed")) {
    return "Please confirm your email address before signing in.";
  }
  if (lower.includes("rate") || lower.includes("too many")) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  return message;
}

export const authService = {
  async login(email: string, password: string): Promise<Session> {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) throw new Error(authMessage(error.message));

    try {
      cached = await buildSession(data.user.id, data.user.email ?? email);
    } catch (profileError) {
      // A valid Supabase user with no usable profile must not stay signed in.
      await supabase.auth.signOut();
      cached = null;
      throw profileError;
    }
    return cached;
  },

  async logout(): Promise<void> {
    cached = null;
    await supabase.auth.signOut();
  },

  currentUser(): Session | null {
    return cached;
  },

  /** Restores the session on app start from the persisted Supabase token. */
  async restore(): Promise<Session | null> {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      cached = null;
      return null;
    }
    try {
      cached = await buildSession(data.session.user.id, data.session.user.email ?? "");
    } catch {
      cached = null;
    }
    return cached;
  },
};
