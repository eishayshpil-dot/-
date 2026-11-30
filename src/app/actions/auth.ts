"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/session";
import { PASSWORD_MIN, authEmailFor, normalizeUsername, usernameError } from "@/lib/username";

const safeNext = (n: unknown) => (typeof n === "string" && n.startsWith("/") && !n.startsWith("//") ? n : "/read");

/** Username + password. The session cookie keeps people signed in on the device. */
export async function signIn(_: unknown, form: FormData): Promise<ActionResult> {
  const username = String(form.get("username") ?? "");
  const password = String(form.get("password") ?? "");
  if (!username.trim() || !password) return { ok: false, error: "צריך למלא שם משתמש וסיסמה." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: authEmailFor(username), password });
  if (error) return { ok: false, error: "שם המשתמש או הסיסמה שגויים." };
  redirect(safeNext(form.get("next")));
}

export async function signUp(_: unknown, form: FormData): Promise<ActionResult> {
  const username = String(form.get("username") ?? "");
  const password = String(form.get("password") ?? "");
  const invalid = usernameError(username);
  if (invalid) return { ok: false, error: invalid };
  if (password.length < PASSWORD_MIN) return { ok: false, error: `הסיסמה צריכה להיות באורך ${PASSWORD_MIN} תווים לפחות.` };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: authEmailFor(username),
    password,
    options: { data: { username: normalizeUsername(username) } },
  });
  if (error) {
    const taken = /registered|exists|already/i.test(error.message);
    return { ok: false, error: taken ? "שם המשתמש הזה כבר תפוס. אפשר לבחור שם אחר." : "ההרשמה לא הצליחה. כדאי לנסות שוב בעוד רגע." };
  }
  if (!data.session) return { ok: false, error: "ההרשמה נשמרה, אבל הכניסה האוטומטית לא הצליחה. אפשר להיכנס עם שם המשתמש והסיסמה." };
  const invite = String(form.get("invite") ?? "").trim();
  redirect(invite ? `/onboarding?invite=${encodeURIComponent(invite)}` : "/onboarding");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
