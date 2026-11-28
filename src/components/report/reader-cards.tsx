"use client";
import { useState, useTransition } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { rateResponse } from "@/app/actions/submissions";
import { Button } from "@/components/ui/button";
import { RATING_KEYS, RATING_LABEL, type Report } from "@/lib/report";

const CONT = { yes: { label: "היה/תה ממשיך/ה", cls: "bg-ok-soft text-ok" }, maybe: { label: "אולי", cls: "bg-warn-soft text-warn" }, no: { label: "לא היה/תה ממשיך/ה", cls: "bg-danger-soft text-danger" } };

export function ReaderCards({ r, submissionId, keyQuestion, canRate }: { r: Report; submissionId: string; keyQuestion: string | null; canRate: boolean }) {
  return (
    <section aria-labelledby="readers-h">
      <h2 id="readers-h" className="mb-1 text-lg font-semibold">
        מה כל קורא/ת כתב/ה
      </h2>
      <p className="mb-4 text-sm text-muted">התגובות אנונימיות. דירוג ״מועיל״ עוזר לנו לזהות את הקוראים הטובים ומזכה אותם בבונוס.</p>
      <div className="grid gap-4">
        {r.readers.map((x) => (
          <article key={x.response_id} className="rounded-2xl border border-line bg-paper p-5" data-testid="reader-card">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">{x.label}</h3>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${CONT[x.continue].cls}`}>{CONT[x.continue].label}</span>
            </header>
            <p className="mt-3 font-serif text-lg leading-relaxed">״{x.note}״</p>
            <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              {x.strongest ? (
                <div>
                  <dt className="text-muted">הרגע הכי חזק</dt>
                  <dd>{x.strongest}</dd>
                </div>
              ) : null}
              {x.weakest ? (
                <div>
                  <dt className="text-muted">הרגע הכי חלש</dt>
                  <dd>{x.weakest}</dd>
                </div>
              ) : null}
              {keyQuestion && x.key_answer ? (
                <div className="sm:col-span-2">
                  <dt className="text-muted">תשובה לשאלה שלך</dt>
                  <dd>{x.key_answer}</dd>
                </div>
              ) : null}
            </dl>
            <p className="mt-3 text-xs text-muted">
              {RATING_KEYS.map((k) => `${RATING_LABEL[k]} ${x.ratings?.[k] ?? "—"}`).join(" · ")}
              {x.dropoff_idx !== null ? ` · איבד/ה עניין בפסקה ${x.dropoff_idx + 1}` : ""}
            </p>
            {canRate ? <Helpful responseId={x.response_id} submissionId={submissionId} initial={x.helpful} /> : null}
          </article>
        ))}
      </div>
    </section>
  );
}

function Helpful({ responseId, submissionId, initial }: { responseId: string; submissionId: string; initial: boolean | null }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (value !== null) {
    return <p className="mt-4 border-t border-line pt-3 text-sm text-muted">{value ? "סימנת שהתגובה הזו מועילה. תודה!" : "סימנת שהתגובה הזו פחות מועילה."}</p>;
  }
  const rate = (h: boolean) =>
    start(async () => {
      const res = await rateResponse(responseId, h, submissionId);
      if (res.ok) setValue(h);
      else setError(res.error);
    });
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm">
      <span className="text-muted">התגובה הזו הייתה:</span>
      <Button size="sm" variant="outline" disabled={pending} onClick={() => rate(true)}>
        <ThumbsUp aria-hidden /> מועילה
      </Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => rate(false)}>
        <ThumbsDown aria-hidden /> לא מועילה
      </Button>
      {error ? <span className="text-danger">{error}</span> : null}
    </div>
  );
}
