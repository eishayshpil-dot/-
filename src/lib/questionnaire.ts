export type Question =
  | { id: string; type: "choice"; label: string; required?: boolean; options: { value: string; label: string }[] }
  | { id: string; type: "ratings"; label: string; required?: boolean; items: { id: string; label: string; hint?: string }[] }
  | { id: string; type: "text" | "textarea"; label: string; required?: boolean; minLength?: number; maxLength?: number; hint?: string }
  | { id: string; type: "key_question"; required?: boolean; maxLength?: number };

export type TemplateSchema = { questions: Question[] };

export const CORE_IDS = new Set(["continue", "ratings", "about", "strongest", "weakest", "key_answer", "note"]);

/** Client-side mirror of submit_response() validation. Returns a map of question id → message. */
export function validateAnswers(
  schema: TemplateSchema,
  values: Record<string, unknown>,
  ctx: { keyQuestion: string | null; minNote: number },
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const q of schema.questions) {
    const v = values[q.id];
    if (q.type === "key_question") {
      if (ctx.keyQuestion && !String(v ?? "").trim()) errors[q.id] = "חסרה תשובה לשאלה של הכותב/ת.";
      continue;
    }
    if (q.type === "choice") {
      if (q.required && !v) errors[q.id] = "צריך לבחור תשובה.";
    } else if (q.type === "ratings") {
      const r = (v ?? {}) as Record<string, number>;
      if (q.required && q.items.some((i) => !(r[i.id] >= 1 && r[i.id] <= 5))) errors[q.id] = "צריך לדרג את כל הקריטריונים.";
    } else {
      const s = String(v ?? "").trim();
      const min = q.id === "note" ? Math.max(q.minLength ?? 0, ctx.minNote) : (q.minLength ?? 0);
      if (q.required && !s) errors[q.id] = "שדה חובה.";
      else if (s && s.length < min) errors[q.id] = `לפחות ${min} תווים (כרגע ${s.length}).`;
      else if (q.maxLength && s.length > q.maxLength) errors[q.id] = `עד ${q.maxLength} תווים.`;
    }
  }
  return errors;
}

export function buildAnswers(schema: TemplateSchema, values: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  const extra: Record<string, unknown> = {};
  for (const q of schema.questions) {
    const v = typeof values[q.id] === "string" ? (values[q.id] as string).trim() : values[q.id];
    if (v === undefined || v === "") continue;
    if (CORE_IDS.has(q.id)) out[q.id] = v;
    else extra[q.id] = v;
  }
  if (Object.keys(extra).length) out.extra = extra;
  return out;
}
