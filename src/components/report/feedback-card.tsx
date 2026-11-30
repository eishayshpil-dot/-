"use client";
import { useState, useTransition } from "react";
import { submitReportFeedback } from "@/app/actions/submissions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { cn } from "@/lib/utils";

type Choice = "yes" | "maybe" | "no";
const OPTIONS: { value: Choice; label: string }[] = [
  { value: "yes", label: "כן" },
  { value: "maybe", label: "אולי" },
  { value: "no", label: "לא" },
];

/** The pilot's key value signal: does the report change what the writer does next? */
export function FeedbackCard({ submissionId, initial }: { submissionId: string; initial?: { will_change: Choice; comment: string | null } | null }) {
  const [choice, setChoice] = useState<Choice | null>(initial?.will_change ?? null);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [saved, setSaved] = useState(!!initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = () =>
    choice &&
    start(async () => {
      const res = await submitReportFeedback(submissionId, choice, comment);
      if (res.ok) setSaved(true);
      else setError(res.error);
    });

  return (
    <section aria-labelledby="fb-h" className="rounded-2xl border border-accent/40 bg-paper p-6 no-print" data-testid="report-feedback">
      <h2 id="fb-h" className="font-serif text-xl font-bold">
        האם תשנו משהו בפתיח בעקבות הדוח?
      </h2>
      <p className="mt-1 text-sm text-muted">שאלה אחת, בשבילנו. כך נדע אם הדוח באמת עוזר.</p>
      <div className="mt-4 grid max-w-sm grid-cols-3 gap-2" role="radiogroup" aria-labelledby="fb-h">
        {OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={choice === o.value}
            onClick={() => {
              setChoice(o.value);
              setSaved(false);
            }}
            className={cn("h-11 rounded-xl border text-base", choice === o.value ? "border-accent bg-accent text-accent-ink" : "border-line bg-bg")}
          >
            {o.label}
          </button>
        ))}
      </div>
      <label htmlFor="fb-comment" className="mt-4 block text-sm font-medium">
        מה תשנו, או למה לא? (לא חובה)
      </label>
      <Textarea id="fb-comment" rows={2} maxLength={1000} value={comment} onChange={(e) => { setComment(e.target.value); setSaved(false); }} className="mt-1" />
      <div className="mt-3 flex items-center gap-3">
        <Button size="sm" onClick={save} disabled={!choice || pending || saved}>
          {saved ? "נשמר, תודה!" : pending ? "שומרים…" : "שליחה"}
        </Button>
        {error ? <span className="text-sm text-danger">{error}</span> : null}
      </div>
    </section>
  );
}
