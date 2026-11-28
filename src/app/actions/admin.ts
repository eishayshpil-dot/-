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
