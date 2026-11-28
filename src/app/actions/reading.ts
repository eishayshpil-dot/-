"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { clientMeta, requireMember, type ActionResult } from "@/lib/session";
import { parseDbError } from "@/lib/errors";
import { processOutbox } from "@/lib/email/outbox";
import type { Reaction } from "@/lib/report";

export async function claimSubmission(form: FormData) {
  const { supabase } = await requireMember();
  const { data, error } = await supabase.rpc("claim_submission", { p_submission: String(form.get("submission_id")) });
  if (error) redirect(`/read?error=${encodeURIComponent(parseDbError(error).message)}`);
  revalidatePath("/read");
  redirect(`/read/${data}`);
}

export async function acceptReadingNda(form: FormData) {
  const { supabase } = await requireMember();
  const id = String(form.get("assignment_id"));
  if (form.get("agree") !== "on") redirect(`/read/${id}?error=${encodeURIComponent("צריך לסמן את תיבת האישור.")}`);
  const meta = await clientMeta();
  const { error } = await supabase.rpc("accept_reading_nda", { p_assignment: id, p_ip: meta.ip, p_user_agent: meta.userAgent });
  if (error) redirect(`/read?error=${encodeURIComponent(parseDbError(error).message)}`);
  redirect(`/read/${id}`);
}

export async function saveProgress(assignmentId: string, scrollPct: number, seconds: number) {
  const { supabase } = await requireMember();
  await supabase.rpc("save_progress", { p_assignment: assignmentId, p_scroll_pct: Math.round(scrollPct), p_seconds: Math.round(seconds) });
}

export async function setDropoff(assignmentId: string, paragraphIdx: number | null): Promise<ActionResult> {
  const { supabase } = await requireMember();
  const { error } = await supabase.rpc("set_dropoff", { p_assignment: assignmentId, p_paragraph_idx: paragraphIdx });
  if (error) return { ok: false, error: parseDbError(error).message };
  return { ok: true };
}

export async function addHighlight(
  assignmentId: string,
  h: { paragraph_idx: number; start_offset: number; end_offset: number; quote: string; reaction: Reaction; note?: string },
): Promise<ActionResult<{ id: string }>> {
  const { supabase } = await requireMember();
  const { data, error } = await supabase
    .from("highlights")
    .insert({ assignment_id: assignmentId, ...h, quote: h.quote.slice(0, 400), note: h.note?.slice(0, 280) || null })
    .select("id")
    .single();
  if (error) return { ok: false, error: parseDbError(error).message };
  return { ok: true, data: { id: data.id } };
}

export async function removeHighlight(id: string): Promise<ActionResult> {
  const { supabase } = await requireMember();
  const { error } = await supabase.from("highlights").delete().eq("id", id);
  if (error) return { ok: false, error: parseDbError(error).message };
  return { ok: true };
}

export async function submitResponse(assignmentId: string, answers: Record<string, unknown>): Promise<ActionResult> {
  const { supabase } = await requireMember();
  const { data, error } = await supabase.rpc("submit_response", { p_assignment: assignmentId, p_answers: answers });
  if (error) return { ok: false, error: parseDbError(error).message };
  // fire emails (credits / report ready) right away; cron is the safety net
  await processOutbox().catch(() => undefined);
  revalidatePath("/read");
  const r = data as { credits_awarded: number; balance: number };
  redirect(`/read/${assignmentId}/done?credits=${r.credits_awarded}&balance=${r.balance}`);
}
