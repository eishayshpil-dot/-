import Link from "next/link";
import { Alert, PageHeader } from "@/components/ui/card";
import { ContinueHeadline } from "./continue-headline";
import { RatingBars } from "./rating-bars";
import { DropoffMap } from "./dropoff-map";
import { ReaderCards } from "./reader-cards";
import { UpgradeCta } from "./upgrade-cta";
import { FeedbackCard } from "./feedback-card";
import type { computeReport, ReportInput } from "@/lib/report";
import { formatDate } from "@/lib/utils";

export function ReportView({ r, input, canRate, backHref = "/write" }: { r: ReturnType<typeof computeReport>; input: ReportInput; canRate: boolean; backHref?: string }) {
  const lists = [
    { title: "על מה הספר, בעיני הקוראים", items: r.readers.map((x) => x.about), hint: "האם המסר שרצית להעביר עבר?" },
    { title: "הרגעים החזקים", items: r.readers.map((x) => x.strongest) },
    { title: "הרגעים החלשים", items: r.readers.map((x) => x.weakest) },
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href={backHref} className="text-sm text-muted hover:text-ink">
          → חזרה
        </Link>
        <PageHeader title={r.title} subtitle={`דוח הפאנל · ${r.genre} · ${formatDate(input.submission.report_ready_at)}`} />
      </div>

      {r.partial ? (
        <Alert tone="warn">
          תאריך היעד הגיע לפני שהפאנל התמלא: {r.readerCount} מתוך {r.panelSize} קוראים סיימו. החלק היחסי של הקרדיטים הוחזר לחשבון שלך.
        </Alert>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        <ContinueHeadline r={r} />
        <RatingBars r={r} />
      </div>

      {r.keyQuestion ? (
        <section className="rounded-2xl border border-line bg-paper p-6">
          <h2 className="text-lg font-semibold">השאלה שלך: {r.keyQuestion}</h2>
          <ul className="mt-3 space-y-2">
            {r.readers
              .filter((x) => x.key_answer)
              .map((x) => (
                <li key={x.response_id} className="border-s-2 border-accent/40 ps-3">
                  <span className="text-xs text-muted">{x.label}</span>
                  <p>{x.key_answer}</p>
                </li>
              ))}
          </ul>
        </section>
      ) : null}

      <DropoffMap r={r} />

      <div className="grid gap-6 md:grid-cols-3">
        {lists.map((l) => (
          <section key={l.title} className="rounded-2xl border border-line bg-paper p-5">
            <h2 className="font-semibold">{l.title}</h2>
            {l.hint ? <p className="text-xs text-muted">{l.hint}</p> : null}
            <ul className="mt-3 space-y-2 text-sm">
              {l.items.filter(Boolean).map((t, i) => (
                <li key={i} className="font-serif text-base leading-relaxed">
                  ״{t}״
                </li>
              ))}
              {l.items.filter(Boolean).length === 0 ? <li className="text-muted">אין תשובות.</li> : null}
            </ul>
          </section>
        ))}
      </div>

      <ReaderCards r={r} submissionId={input.submission.id} keyQuestion={r.keyQuestion} canRate={canRate} />
      {canRate ? <FeedbackCard submissionId={input.submission.id} initial={input.feedback} /> : null}
      {canRate ? <UpgradeCta submissionId={input.submission.id} /> : null}
    </div>
  );
}
