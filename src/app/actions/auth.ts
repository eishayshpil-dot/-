"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/session";

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const safeNext = (n: unknown) => (typeof n === "string" && n.startsWith("/") && !n.startsWith("//") ? n : "/read");

export async function sendMagicLink(_: unknown, form: FormData): Promise<ActionResult<{ email: string }>> {
  const email = String(form.get("email") ?? "").trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: "כתובת המייל לא נראית תקינה." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${site()}/auth/callback?next=${encodeURIComponent(safeNext(form.get("next")))}` },
  });
  if (error) return { ok: false, error: "לא הצלחנו לשלוח קישור. כדאי לנסות שוב בעוד דקה." };
  return { ok: true, data: { email } };
}

/** 6-digit code from the same email — needed inside the Android app, where the link opens in the browser. */
export async function verifyEmailCode(_: unknown, form: FormData): Promise<ActionResult> {
  const email = String(form.get("email") ?? "").trim();
  const token = String(form.get("code") ?? "").replace(/\D/g, "");
  if (token.length < 6) return { ok: false, error: "הקוד צריך להכיל 6 ספרות." };
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) return { ok: false, error: "הקוד שגוי או שפג תוקפו. אפשר לבקש קוד חדש." };
  redirect(safeNext(form.get("next")));
}

export async function signInWithGoogle(form: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${site()}/auth/callback?next=${encodeURIComponent(safeNext(form.get("next")))}` },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

/** Local/dev only (NEXT_PUBLIC_DEV_PASSWORD_LOGIN=true). */
export async function devPasswordLogin(_: unknown, form: FormData): Promise<ActionResult> {
  if (process.env.NEXT_PUBLIC_DEV_PASSWORD_LOGIN !== "true") return { ok: false, error: "לא זמין." };
  const supabase = await createClient();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  let { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error && form.get("signup") === "on") ({ error } = await supabase.auth.signUp({ email, password }));
  if (error) return { ok: false, error: "פרטי ההתחברות שגויים." };
  redirect(safeNext(form.get("next")));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
