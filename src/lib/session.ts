import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type Profile = {
  id: string;
  email: string | null;
  username: string | null;
  display_name: string | null;
  role: "member" | "admin";
  reader_level: "new" | "active" | "verified" | "lead";
  birth_year: number | null;
  read_genres: number[];
  write_genres: number[];
  credit_balance: number;
  reputation: number;
  reader_code: string;
  onboarded_at: string | null;
  suspended_at: string | null;
};

export const getSession = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null };
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>();
  return { supabase, user, profile };
});

/** Signed-in, onboarded, not suspended. */
export async function requireMember() {
  const s = await getSession();
  if (!s.user || !s.profile) redirect("/login");
  if (!s.profile.onboarded_at) redirect("/onboarding");
  return { supabase: s.supabase, user: s.user, profile: s.profile };
}

export async function requireAdmin() {
  const s = await requireMember();
  if (s.profile.role !== "admin") redirect("/");
  return s;
}

export async function clientMeta() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  return { ip, userAgent: h.get("user-agent")?.slice(0, 300) ?? null };
}

export async function getSettings(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.from("app_settings").select("key, value");
  const map = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  return {
    welcomeCredits: Number(map.welcome_credits ?? 5),
    readingReward: Number(map.reading_reward ?? 1),
    helpfulBonus: Number(map.helpful_bonus ?? 1),
    minWords: Number(map.min_words ?? 3000),
    maxWords: Number(map.max_words ?? 5000),
    claimHours: Number(map.claim_hours ?? 48),
    deadlineDays: Number(map.deadline_days ?? 7),
    minNoteChars: Number(map.min_note_chars ?? 125),
  };
}

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string; code?: string; detail?: string };
