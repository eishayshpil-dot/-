"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMember, type ActionResult } from "@/lib/session";
import { parseDbError } from "@/lib/errors";
import { paragraphize } from "@/lib/text";

const schema = z.object({
  title: z.string().trim().min(1, "חסרה כותרת.").max(120),
  genre_id: z.coerce.number().int().positive("צריך לבחור ז׳אנר."),
  audience: z.string().trim().max(80).optional(),
  blurb: z.string().trim().max(300, "התקציר ארוך מ-300 תווים.").optional(),
  key_question: z.string().trim().max(300).optional(),
  package_id: z.coerce.number().int().positive("צריך לבחור חבילה."),
  text: z.string().min(1, "חסר טקסט."),
  nda: z.literal("on", { message: "צריך לאשר את תנאי ההגשה." }),
});

export async function createSubmission(_: unknown, form: FormData): Promise<ActionResult<{ missing?: number }>> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { supabase } = await requireMember();
  const d = parsed.data;
  const { data: id, error } = await supabase.rpc("create_submission", {
    p_title: d.title,
    p_genre_id: d.genre_id,
    p_audience: d.audience ?? null,
    p_blurb: d.blurb ?? null,
    p_key_question: d.key_question ?? null,
    p_package_id: d.package_id,
    p_paragraphs: paragraphize(d.text),
  });
  if (error) {
    const e = parseDbError(error);
    return { ok: false, error: e.message, code: e.code, detail: e.detail };
  }
  revalidatePath("/write");
  redirect(`/write/${id}?created=1`);
}

export async function deleteSubmission(form: FormData) {
  const { supabase } = await requireMember();
  const id = String(form.get("id"));
  const { error } = await supabase.rpc("delete_submission", { p_submission: id });
  if (error) redirect(`/write/${id}?error=${encodeURIComponent(parseDbError(error).message)}`);
  revalidatePath("/write");
  redirect("/write?deleted=1");
}

export async function rateResponse(responseId: string, helpful: boolean, submissionId: string): Promise<ActionResult> {
  const { supabase } = await requireMember();
  const { error } = await supabase.rpc("rate_response", { p_response: responseId, p_helpful: helpful });
  if (error) return { ok: false, error: parseDbError(error).message };
  revalidatePath(`/write/${submissionId}/report`);
  return { ok: true };
}

export async function submitReportFeedback(submissionId: string, willChange: "yes" | "maybe" | "no", comment: string): Promise<ActionResult> {
  const { supabase } = await requireMember();
  const { error } = await supabase.rpc("submit_report_feedback", { p_submission: submissionId, p_will_change: willChange, p_comment: comment.slice(0, 1000) });
  if (error) return { ok: false, error: parseDbError(error).message };
  return { ok: true };
}
