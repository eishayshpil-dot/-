"use client";
import { useEffect, useState, useTransition } from "react";
import { submitResponse } from "@/app/actions/reading";
import { Alert, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Hint, Input, Textarea } from "@/components/ui/field";
import { buildAnswers, validateAnswers, type TemplateSchema } from "@/lib/questionnaire";
import { cn } from "@/lib/utils";

export function QuestionnaireForm({ assignmentId, schema, keyQuestion, minNote }: { assignmentId: string; schema: TemplateSchema; keyQuestion: string | null; minNote: number }) {
  const draftKey = `petach.q.${assignmentId}`;
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    try {
      const d = localStorage.getItem(draftKey);
      if (d) setValues(JSON.parse(d));
    } catch {
      /* ignore */
    }
  }, [draftKey]);
  useEffect(() => {
    try {
      localStorage.setItem(draftKey, JSON.stringify(values));
    } catch {
      /* ignore */
    }
  }, [draftKey, values]);

  const set = (id: string, v: unknown) => setValues((x) => ({ ...x, [id]: v }));

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateAnswers(schema, values, { keyQuestion, minNote });
    setErrors(errs);
    if (Object.keys(errs).length) {
      document.getElementById(`q-${Object.keys(errs)[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setServerError(null);
    start(async () => {
      try {
        localStorage.removeItem(draftKey);
      } catch {
        /* ignore */
      }
      const res = await submitResponse(assignmentId, buildAnswers(schema, values));
      if (res && !res.ok) setServerError(res.error);
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {schema.questions.map((q, n) => {
        if (q.type === "key_question" && !keyQuestion) return null;
        const err = errors[q.id];
        const label = q.type === "key_question" ? `השאלה של הכותב/ת: ${keyQuestion}` : q.label;
        const core = q.id === "continue";
        return (
          <Card key={q.id} id={`q-${q.id}`} className={cn(core && "border-accent/50", err && "border-danger")}>
            <fieldset aria-invalid={!!err} aria-describedby={err ? `e-${q.id}` : undefined}>
              <legend className={cn("mb-3 font-semibold", core && "font-serif text-xl")}>
                <span className="me-2 text-sm text-muted">{n + 1}.</span>
                {label}
              </legend>

              {q.type === "choice" ? (
                <div className="grid grid-cols-3 gap-2">
                  {q.options.map((o) => (
                    <label key={o.value} className="cursor-pointer">
                      <input type="radio" name={q.id} value={o.value} checked={values[q.id] === o.value} onChange={() => set(q.id, o.value)} className="peer sr-only" />
                      <span className="flex h-12 items-center justify-center rounded-xl border border-line bg-bg text-base peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-ink peer-focus-visible:outline peer-focus-visible:outline-3 peer-focus-visible:outline-[var(--focus)]">
                        {o.label}
                      </span>
                    </label>
                  ))}
                </div>
              ) : null}

              {q.type === "ratings" ? (
                <div className="space-y-4">
                  {q.items.map((item) => {
                    const cur = ((values[q.id] ?? {}) as Record<string, number>)[item.id];
                    return (
                      <div key={item.id} role="radiogroup" aria-label={item.label}>
                        <div className="mb-1.5 flex items-baseline justify-between gap-2">
                          <span className="font-medium">{item.label}</span>
                          {item.hint ? <span className="text-xs text-muted">{item.hint}</span> : null}
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {[1, 2, 3, 4, 5].map((v) => (
                            <label key={v} className="cursor-pointer">
                              <input
                                type="radio"
                                name={`${q.id}.${item.id}`}
                                value={v}
                                checked={cur === v}
                                onChange={() => set(q.id, { ...((values[q.id] ?? {}) as object), [item.id]: v })}
                                className="peer sr-only"
                                aria-label={`${item.label}: ${v}`}
                              />
                              <span className="flex h-11 items-center justify-center rounded-lg border border-line bg-bg peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-ink peer-focus-visible:outline peer-focus-visible:outline-3 peer-focus-visible:outline-[var(--focus)]">
                                {v}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  <p className="flex justify-between text-xs text-muted">
                    <span>1 = בכלל לא</span>
                    <span>5 = מאוד</span>
                  </p>
                </div>
              ) : null}

              {q.type === "text" ? <Input id={`in-${q.id}`} value={String(values[q.id] ?? "")} maxLength={q.maxLength} onChange={(e) => set(q.id, e.target.value)} aria-label={label} /> : null}

              {q.type === "textarea" || q.type === "key_question" ? (
                <>
                  <Textarea id={`in-${q.id}`} rows={q.id === "note" ? 5 : 3} value={String(values[q.id] ?? "")} maxLength={q.maxLength} onChange={(e) => set(q.id, e.target.value)} aria-label={label} />
                  {q.type === "textarea" && q.hint ? <Hint>{q.hint}</Hint> : null}
                  {q.id === "note" ? (
                    <p className={cn("mt-1 text-sm", String(values.note ?? "").trim().length >= minNote ? "text-ok" : "text-muted")} aria-live="polite">
                      {String(values.note ?? "").trim().length} / {minNote} תווים לפחות
                    </p>
                  ) : null}
                </>
              ) : null}

              {err ? (
                <p id={`e-${q.id}`} className="mt-2 text-sm text-danger">
                  {err}
                </p>
              ) : null}
            </fieldset>
          </Card>
        );
      })}
      {serverError ? <Alert tone="danger">{serverError}</Alert> : null}
      {Object.keys(errors).length ? <Alert tone="danger">יש {Object.keys(errors).length} שאלות שצריך להשלים.</Alert> : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending} aria-busy={pending}>
        {pending ? "שולחים…" : "שליחה וקבלת קרדיט"}
      </Button>
    </form>
  );
}
