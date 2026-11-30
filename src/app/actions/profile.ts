"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { clientMeta, getSession, type ActionResult } from "@/lib/session";
import { parseDbError } from "@/lib/errors";

const schema = z.object({
  display_name: z.string().trim().min(1, "צריך לבחור שם תצוגה.").max(40, "עד 40 תווים."),
  birth_year: z.coerce.number().int().min(1900).max(new Date().getFullYear()),
  read_genres: z.array(z.coerce.number().int()),
  write_genres: z.array(z.coerce.number().int()),
  terms: z.literal("on", { message: "צריך לאשר את התקנון ואת התחייבות הסודיות." }),
});

export async function completeOnboarding(_: unknown, form: FormData): Promise<ActionResult> {
  const parsed = schema.safeParse({
    display_name: form.get("display_name"),
    birth_year: form.get("birth_year"),
    read_genres: form.getAll("read_genres"),
    write_genres: form.getAll("write_genres"),
    terms: form.get("terms"),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { supabase, user } = await getSession();
  if (!user) redirect("/login");
  const meta = await clientMeta();
  const { error } = await supabase.rpc("complete_onboarding", {
    p_display_name: parsed.data.display_name,
    p_birth_year: parsed.data.birth_year,
    p_read_genres: parsed.data.read_genres,
    p_write_genres: parsed.data.write_genres,
    p_ip: meta.ip,
    p_user_agent: meta.userAgent,
    p_invite_code: String(form.get("invite_code") ?? "").trim() || null,
  });
  if (error) return { ok: false, error: parseDbError(error).message };
  const next = String(form.get("next") ?? "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : parsed.data.write_genres.length && !parsed.data.read_genres.length ? "/write" : "/read");
}

const updateSchema = schema.omit({ terms: true });

export async function updateProfile(_: unknown, form: FormData): Promise<ActionResult> {
  const parsed = updateSchema.safeParse({
    display_name: form.get("display_name"),
    birth_year: form.get("birth_year"),
    read_genres: form.getAll("read_genres"),
    write_genres: form.getAll("write_genres"),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { supabase, user } = await getSession();
  if (!user) redirect("/login");
  const age = new Date().getFullYear() - parsed.data.birth_year;
  if (parsed.data.read_genres.length && age < 18) return { ok: false, error: "קריאה בפאנל פתוחה מגיל 18 ומעלה." };
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  if (error) return { ok: false, error: parseDbError(error).message };
  revalidatePath("/profile");
  return { ok: true };
}

export async function trackEvent(name: "report_viewed" | "upgrade_clicked", props: Record<string, unknown> = {}) {
  const { supabase, user } = await getSession();
  if (!user) return;
  await supabase.rpc("track", { p_name: name, p_props: props });
}

export async function fileFlag(_: unknown, form: FormData): Promise<ActionResult> {
  const { supabase, user } = await getSession();
  if (!user) redirect("/login");
  const kind = String(form.get("kind") ?? "leak");
  const details = String(form.get("details") ?? "").trim();
  if (!["leak", "review_quality", "other"].includes(kind)) return { ok: false, error: "סוג דיווח לא תקין." };
  if (details.length < 10) return { ok: false, error: "כדאי לפרט קצת יותר (לפחות 10 תווים)." };
  const submission = String(form.get("submission_id") ?? "") || null;
  const { error } = await supabase.from("flags").insert({ kind, details: details.slice(0, 2000), reporter_id: user.id, submission_id: submission });
  if (error) return { ok: false, error: parseDbError(error).message };
  return { ok: true };
}

export async function changePassword(_: unknown, form: FormData): Promise<ActionResult> {
  const { supabase, user } = await getSession();
  if (!user) redirect("/login");
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return { ok: false, error: "הסיסמה צריכה להיות באורך 8 תווים לפחות." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false, error: "לא הצלחנו לשנות את הסיסמה. כדאי לנסות שוב." };
  return { ok: true };
}
