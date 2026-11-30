"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/session";
import { parseDbError } from "@/lib/errors";
import { processOutbox } from "@/lib/email/outbox";

function back(path: string, error?: { message: string }, msg?: string): never {
  const q = error ? `?error=${encodeURIComponent(parseDbError(error).message)}` : msg ? `?ok=${encodeURIComponent(msg)}` : "";
  redirect(path + q);
}

async function run(path: string, fn: (s: Awaited<ReturnType<typeof requireAdmin>>["supabase"]) => PromiseLike<{ error: { message: string } | null }>, okMsg: string) {
  const { supabase } = await requireAdmin();
  const { error } = await fn(supabase);
  if (!error) await processOutbox().catch(() => undefined);
  revalidatePath(path);
  back(path, error ?? undefined, error ? undefined : okMsg);
}

export async function reviewSubmission(form: FormData) {
  const id = String(form.get("id"));
  const approve = form.get("decision") === "approve";
  await run(`/admin/submissions/${id}`, (s) => s.rpc("admin_review_submission", { p_submission: id, p_approve: approve, p_reason: String(form.get("reason") ?? "") || null }), approve ? "הפתיח אושר ונכנס לתור" : "הפתיח נדחה והקרדיטים הוחזרו");
}

export async function assignReader(form: FormData) {
  const id = String(form.get("id"));
  await run(`/admin/submissions/${id}`, (s) => s.rpc("admin_assign_reader", { p_submission: id, p_reader: String(form.get("reader_id")), p_reason: String(form.get("reason") ?? "") || null }), "הקורא/ת שובצ/ה");
}

export async function extendDeadline(form: FormData) {
  const id = String(form.get("id"));
  const date = String(form.get("deadline"));
  await run(`/admin/submissions/${id}`, (s) => s.rpc("admin_extend_deadline", { p_submission: id, p_deadline: new Date(date).toISOString(), p_reason: String(form.get("reason") ?? "") || null }), "תאריך היעד עודכן");
}

export async function finalizeNow(form: FormData) {
  const id = String(form.get("id"));
  await run(`/admin/submissions/${id}`, (s) => s.rpc("admin_finalize_now", { p_submission: id, p_reason: String(form.get("reason") ?? "") || null }), "הדוח נפתח");
}

export async function refundSubmission(form: FormData) {
  const id = String(form.get("id"));
  await run(
    `/admin/submissions/${id}`,
    (s) => s.rpc("admin_adjust_credits", { p_user: String(form.get("author_id")), p_amount: Number(form.get("amount")), p_reason: String(form.get("reason") ?? ""), p_ref: id }),
    "הזיכוי בוצע",
  );
}

export async function adjustCredits(form: FormData) {
  const id = String(form.get("user_id"));
  await run(`/admin/users/${id}`, (s) => s.rpc("admin_adjust_credits", { p_user: id, p_amount: Number(form.get("amount")), p_reason: String(form.get("reason") ?? "") }), "היתרה עודכנה");
}

export async function updateUser(form: FormData) {
  const id = String(form.get("user_id"));
  const suspend = form.get("suspend");
  await run(
    `/admin/users/${id}`,
    (s) =>
      s.rpc("admin_update_user", {
        p_user: id,
        p_role: (form.get("role") as string) || null,
        p_level: (form.get("reader_level") as string) || null,
        p_suspend: suspend === "yes" ? true : suspend === "no" ? false : null,
        p_reason: String(form.get("reason") ?? "") || null,
      }),
    "המשתמש עודכן",
  );
}

export async function resolveFlag(form: FormData) {
  await run(`/admin/flags`, (s) => s.rpc("admin_resolve_flag", { p_flag: String(form.get("id")), p_status: String(form.get("status")), p_reason: String(form.get("reason") ?? "") || null }), "הדיווח עודכן");
}

export async function reviewQuality(form: FormData) {
  const action = String(form.get("action"));
  const msg = action === "reject" ? "הביקורת נדחתה והקרדיט בוטל" : action === "warn" ? "נשלחה אזהרה לקורא/ת" : "הביקורת אושרה";
  await run(`/admin/quality`, (s) => s.rpc("admin_review_quality", { p_flag: String(form.get("id")), p_action: action, p_reason: String(form.get("reason") ?? "") || null }), msg);
}

export async function createInvites(form: FormData) {
  const { supabase } = await requireAdmin();
  const expires = String(form.get("expires") ?? "");
  const { data, error } = await supabase.rpc("admin_create_invites", {
    p_count: Number(form.get("count") ?? 1),
    p_prefix: String(form.get("prefix") ?? "PETACH"),
    p_max_uses: Number(form.get("max_uses") ?? 1),
    p_bonus: Number(form.get("bonus") ?? 0),
    p_note: String(form.get("note") ?? "") || null,
    p_expires: expires ? new Date(expires).toISOString() : null,
  });
  revalidatePath("/admin/invites");
  if (error) back("/admin/invites", error);
  redirect(`/admin/invites?created=${encodeURIComponent((data as string[]).join(","))}`);
}

export async function toggleInvite(form: FormData) {
  const code = String(form.get("code"));
  await run(`/admin/invites`, (s) => s.rpc("admin_set_invite_active", { p_code: code, p_active: form.get("active") === "true" }), "הקוד עודכן");
}

export async function updateSetting(form: FormData) {
  const key = String(form.get("key"));
  const kind = String(form.get("kind"));
  const raw = String(form.get("value") ?? "");
  const value = kind === "bool" ? raw === "true" : Number(raw);
  if (kind !== "bool" && !Number.isFinite(value)) back("/admin/settings", { message: "INVALID" });
  await run(`/admin/settings`, (s) => s.rpc("admin_set_setting", { p_key: key, p_value: value, p_reason: String(form.get("reason") ?? "") || null }), "ההגדרה נשמרה");
}

/** Username accounts have no email, so an admin issues a temporary password (shown once, never stored). */
export async function resetUserPassword(_: unknown, form: FormData): Promise<{ ok: boolean; password?: string; error?: string }> {
  const { supabase } = await requireAdmin();
  const userId = String(form.get("user_id"));
  const { error: logError } = await supabase.rpc("admin_log_password_reset", { p_user: userId, p_reason: String(form.get("reason") ?? "") || null });
  if (logError) return { ok: false, error: parseDbError(logError).message };
  const { randomBytes } = await import("node:crypto");
  const password = randomBytes(9).toString("base64url");
  const { createServiceClient } = await import("@/lib/supabase/service");
  const { error } = await createServiceClient().auth.admin.updateUserById(userId, { password });
  if (error) return { ok: false, error: "האיפוס לא הצליח. כדאי לנסות שוב." };
  return { ok: true, password };
}
