import Link from "next/link";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteSubmission } from "@/app/actions/submissions";
import { Button } from "@/components/ui/button";
import { Alert, Card, PageHeader } from "@/components/ui/card";
import { FlashFromQuery, SubmissionStatus } from "@/components/status";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireMember } from "@/lib/session";
import { formatDate, timeLeft } from "@/lib/utils";

export const metadata = { title: "פתיח" };

export default async function SubmissionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string; error?: string }> }) {
  const [{ id }, { created, error }] = await Promise.all([params, searchParams]);
  const { supabase, profile } = await requireMember();
  const { data: s } = await supabase
    .from("submissions")
    .select("*, genres(name), packages(name)")
    .eq("id", id)
    .eq("author_id", profile.id)
    .maybeSingle();
  if (!s) notFound();

  const steps = [
    { key: "pending_review", label: "ממתין לאישור", done: s.status !== "pending_review" },
    { key: "in_reading", label: "בקריאה", done: s.status === "report_ready" },
    { key: "report_ready", label: "הדוח מוכן", done: s.status === "report_ready" },
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <FlashFromQuery ok={created ? "הפתיח הוגש. נעדכן אותך במייל בכל שלב." : undefined} error={error} />
      <PageHeader title={s.title} subtitle={`${s.genres?.name ?? ""} · ${s.word_count.toLocaleString("he-IL")} מילים · הוגש ב-${formatDate(s.created_at)}`} action={<SubmissionStatus status={s.status} />} />

      {s.status === "rejected" ? (
        <Alert tone="danger" className="mb-4">
          <strong>הפתיח לא אושר.</strong> {s.reject_reason} הקרדיטים הוחזרו לחשבון שלך.
        </Alert>
      ) : (
        <Card className="mb-4">
          <ol className="grid grid-cols-3 gap-2 text-center text-sm" aria-label="סטטוס">
            {steps.map((st) => {
              const current = st.key === s.status;
              return (
                <li key={st.key} aria-current={current ? "step" : undefined}>
                  <span className={`mx-auto mb-1 block size-3 rounded-full ${st.done || current ? "bg-accent" : "bg-line"}`} aria-hidden />
                  <span className={current ? "font-semibold" : "text-muted"}>{st.label}</span>
                </li>
              );
            })}
          </ol>
          {s.status === "in_reading" ? (
            <p className="mt-5 text-center">
              <strong>{s.readers_completed}</strong> מתוך {s.panel_size} קוראים סיימו. תאריך היעד: {formatDate(s.deadline_at)} ({timeLeft(s.deadline_at)}).
            </p>
          ) : null}
          {s.status === "pending_review" ? <p className="mt-5 text-center text-muted">בדרך כלל זה לוקח עד יום עבודה אחד.</p> : null}
          {s.status === "report_ready" ? (
            <div className="mt-5 text-center">
              <Button asChild>
                <Link href={`/write/${s.id}/report`}>לצפייה בדוח</Link>
              </Button>
            </div>
          ) : null}
        </Card>
      )}

      <Card className="space-y-3 text-sm">
        <h2 className="font-semibold">פרטי ההגשה</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          <dt className="text-muted">חבילה</dt>
          <dd>{s.packages?.name}</dd>
          <dt className="text-muted">קהל יעד</dt>
          <dd>{s.audience ?? "—"}</dd>
          <dt className="text-muted">תקציר</dt>
          <dd>{s.blurb ?? "—"}</dd>
          <dt className="text-muted">השאלה שלך</dt>
          <dd>{s.key_question ?? "—"}</dd>
        </dl>
      </Card>

      <details className="mt-8 rounded-xl border border-danger/30 p-4">
        <summary className="cursor-pointer text-sm font-medium text-danger">מחיקת הפתיח</summary>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          המחיקה מוחקת את הטקסט, את התגובות ואת הדוח לצמיתות.
          {s.status === "in_reading" ? " קוראים שכבר התחילו לקרוא יקבלו קרדיט על הזמן שלהם, והקרדיטים שלך לא יוחזרו." : ""}
        </p>
        <form action={deleteSubmission} className="mt-3">
          <input type="hidden" name="id" value={s.id} />
          <SubmitButton variant="danger" size="sm" pendingText="מוחקים…">
            <Trash2 aria-hidden /> למחוק לצמיתות
          </SubmitButton>
        </form>
      </details>
    </div>
  );
}
