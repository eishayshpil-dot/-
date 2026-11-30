import Link from "next/link";
import { reviewQuality } from "@/app/actions/admin";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { ActionForm } from "@/components/admin/action-buttons";
import { FlashFromQuery } from "@/components/status";
import { requireAdmin } from "@/lib/session";
import { readingMinutes } from "@/lib/text";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "בקרת איכות" };

const REASON_LABEL: Record<string, string> = {
  too_fast: "קריאה מהירה מדי",
  not_scrolled: "לא גלל/ה עד הסוף",
  uniform_scores: "כל הציונים זהים",
  repetitive_note: "הערה שחוזרת על עצמה",
};

type Row = {
  id: string; reasons: string[]; status: string; resolution: string | null; created_at: string; details: string; response_id: string;
  submissions: { id: string; title: string; word_count: number } | null;
  responses: { answers: { continue: string; ratings: Record<string, number>; note?: string; about?: string }; excluded: boolean;
    reading_assignments: { active_seconds: number; max_scroll_pct: number; profiles: { id: string; display_name: string; reputation: number } | null } | null } | null;
};

export default async function QualityPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; all?: string }> }) {
  const flash = await searchParams;
  const { supabase } = await requireAdmin();
  let q = supabase
    .from("flags")
    .select("id, reasons, status, resolution, created_at, details, response_id, submissions(id, title, word_count), responses(answers, excluded, reading_assignments(active_seconds, max_scroll_pct, profiles:reader_id(id, display_name, reputation)))")
    .eq("kind", "review_quality")
    .order("created_at", { ascending: false })
    .limit(100);
  if (!flash.all) q = q.eq("status", "open");
  const { data } = await q.returns<Row[]>();

  return (
    <>
      <FlashFromQuery ok={flash.ok} error={flash.error} />
      <PageHeader
        title="בקרת איכות"
        subtitle="ביקורות שסומנו אוטומטית או דווחו. אישור משאיר אותן בדוח, דחייה מסירה אותן מהדוח ושוללת את הקרדיט, ואזהרה שולחת מייל לקורא/ת."
        action={<Link href={flash.all ? "/admin/quality" : "/admin/quality?all=1"} className="text-sm text-accent hover:underline">{flash.all ? "רק פתוחים" : "להציג גם מטופלים"}</Link>}
      />
      {!data?.length ? (
        <EmptyState title="אין ביקורות שממתינות לבדיקה">כל הביקורות עברו את הבדיקות האוטומטיות.</EmptyState>
      ) : (
        <ul className="space-y-4">
          {data.map((f) => {
            const a = f.responses?.reading_assignments;
            const reader = a?.profiles;
            const expected = f.submissions ? readingMinutes(f.submissions.word_count) : 0;
            const ratings = f.responses?.answers.ratings ?? {};
            return (
              <li key={f.id}>
                <Card className={f.status === "open" ? "border-warn/50" : "opacity-75"} data-testid="quality-flag">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    {f.reasons.map((r) => <Badge key={r} tone="warn">{REASON_LABEL[r] ?? r}</Badge>)}
                    {f.reasons.length === 0 ? <Badge tone="warn">דיווח ידני</Badge> : null}
                    {f.status !== "open" ? <Badge>{f.resolution === "reject" ? "נדחה" : f.resolution === "warn" ? "אזהרה" : "אושר"}</Badge> : null}
                    <span className="text-muted">{formatDateTime(f.created_at)}</span>
                  </div>
                  <div className="mt-3 grid gap-4 text-sm sm:grid-cols-3">
                    <div>
                      <p className="text-muted">פתיח</p>
                      {f.submissions ? <Link href={`/admin/submissions/${f.submissions.id}`} className="font-medium text-accent hover:underline">{f.submissions.title}</Link> : "—"}
                    </div>
                    <div>
                      <p className="text-muted">קורא/ת</p>
                      {reader ? <Link href={`/admin/users/${reader.id}`} className="font-medium text-accent hover:underline">{reader.display_name}</Link> : "—"}
                      {reader ? <span className="text-muted"> · מוניטין {reader.reputation}</span> : null}
                    </div>
                    <div>
                      <p className="text-muted">זמן קריאה / גלילה</p>
                      <p>
                        {Math.round((a?.active_seconds ?? 0) / 60)} דק׳ (צפוי כ-{expected}) · {a?.max_scroll_pct ?? 0}%
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 rounded-xl bg-bg p-3 text-sm">
                    <p className="text-muted">ציונים: {Object.entries(ratings).map(([k, v]) => `${k} ${v}`).join(" · ")} · המשך: {f.responses?.answers.continue}</p>
                    <p className="mt-1 font-serif text-base">״{f.responses?.answers.note}״</p>
                  </div>
                  {f.status === "open" ? (
                    <ActionForm
                      action={reviewQuality}
                      hidden={{ id: f.id }}
                      field="action"
                      className="mt-3 flex flex-wrap items-center gap-2"
                      buttons={[
                        { value: "approve", label: "אישור" },
                        { value: "warn", label: "אזהרה", variant: "soft" },
                        { value: "reject", label: "דחייה ושלילת קרדיט", variant: "danger" },
                      ]}
                    >
                      <Input name="reason" placeholder="סיבה (חובה בדחייה, נשלחת לקורא/ת)" className="h-9 max-w-sm" aria-label="סיבה" />
                    </ActionForm>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
