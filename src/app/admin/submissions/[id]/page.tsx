import Link from "next/link";
import { notFound } from "next/navigation";
import { assignReader, extendDeadline, finalizeNow, refundSubmission, reviewSubmission } from "@/app/actions/admin";
import { Table, Td, Th } from "@/components/admin/table";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FlashFromQuery, SubmissionStatus } from "@/components/status";
import { requireAdmin } from "@/lib/session";
import { formatDate, formatDateTime } from "@/lib/utils";

export const metadata = { title: "פתיח" };

const A_STATUS: Record<string, string> = { claimed: "בקריאה", completed: "הושלם", expired: "פג", abandoned: "נסגר" };

export default async function AdminSubmission({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [{ id }, flash] = await Promise.all([params, searchParams]);
  const { supabase } = await requireAdmin();
  const { data: s } = await supabase
    .from("submissions")
    .select("*, genres(name), packages(name), profiles:author_id(id, display_name, username)")
    .eq("id", id)
    .maybeSingle();
  if (!s) notFound();
  const author = s.profiles as { id: string; display_name: string; username: string | null };

  const [{ data: assignments }, { data: paragraphs }, { data: logs }, { data: candidates }] = await Promise.all([
    supabase
      .from("reading_assignments")
      .select("id, status, claimed_at, expires_at, completed_at, max_scroll_pct, active_seconds, assigned_by, profiles:reader_id(id, display_name, email)")
      .eq("submission_id", id)
      .order("claimed_at"),
    supabase.from("submission_paragraphs").select("idx, body").eq("submission_id", id).order("idx").limit(3),
    supabase.from("access_logs").select("id, action, ip, created_at, profiles:user_id(display_name)").eq("submission_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("profiles").select("id, display_name, username, read_genres").is("suspended_at", null).neq("id", s.author_id).order("display_name").limit(500),
  ]);
  const taken = new Set((assignments ?? []).filter((a) => a.status === "claimed" || a.status === "completed").map((a) => (a.profiles as unknown as { id: string }).id));
  const eligible = (candidates ?? []).filter((c) => !taken.has(c.id));
  eligible.sort((a, b) => Number(b.read_genres.includes(s.genre_id)) - Number(a.read_genres.includes(s.genre_id)));
  const defaultDeadline = s.deadline_at ? new Date(new Date(s.deadline_at).getTime() + 3 * 86_400_000).toISOString().slice(0, 16) : "";

  return (
    <>
      <FlashFromQuery {...flash} />
      <Link href="/admin/submissions" className="text-sm text-muted hover:text-ink">→ כל הפתיחים</Link>
      <PageHeader
        title={s.title}
        subtitle={
          <>
            {s.genres?.name} · {s.word_count.toLocaleString("he-IL")} מילים · {s.packages?.name} · מאת{" "}
            <Link href={`/admin/users/${author.id}`} className="text-accent hover:underline">{author.display_name}</Link>
          </>
        }
        action={<SubmissionStatus status={s.status} />}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card>
            <h2 className="font-semibold">פרטים</h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              <dt className="text-muted">תקציר</dt><dd>{s.blurb ?? "—"}</dd>
              <dt className="text-muted">שאלה אישית</dt><dd>{s.key_question ?? "—"}</dd>
              <dt className="text-muted">קהל יעד</dt><dd>{s.audience ?? "—"}</dd>
              <dt className="text-muted">הוגש</dt><dd>{formatDateTime(s.created_at)}</dd>
              <dt className="text-muted">אושר</dt><dd>{formatDateTime(s.approved_at)}</dd>
              <dt className="text-muted">תאריך יעד</dt><dd>{formatDateTime(s.deadline_at)}</dd>
              <dt className="text-muted">עלות</dt><dd>{s.credit_cost} קרדיטים</dd>
              {s.reject_reason ? (<><dt className="text-muted">סיבת דחייה</dt><dd>{s.reject_reason}</dd></>) : null}
            </dl>
          </Card>

          <Card>
            <h2 className="font-semibold">תחילת הטקסט</h2>
            <div className="mt-3 space-y-3 font-serif leading-loose">
              {paragraphs?.map((p) => <p key={p.idx}>{p.body}</p>)}
            </div>
            <p className="mt-2 text-xs text-muted">{s.paragraph_count} פסקאות בסך הכול.</p>
          </Card>

          <section>
            <h2 className="mb-2 font-semibold">קוראים ({s.readers_completed}/{s.panel_size} סיימו)</h2>
            <Table>
              <thead><tr><Th>קורא/ת</Th><Th>סטטוס</Th><Th>נלקח</Th><Th>הושלם</Th><Th>גלילה</Th><Th>זמן קריאה</Th></tr></thead>
              <tbody>
                {assignments?.map((a) => {
                  const p = a.profiles as unknown as { id: string; display_name: string };
                  return (
                    <tr key={a.id}>
                      <Td><Link href={`/admin/users/${p.id}`} className="text-accent hover:underline">{p.display_name}</Link>{a.assigned_by ? <span className="ms-1 text-xs text-muted">(שיבוץ ידני)</span> : null}</Td>
                      <Td>{A_STATUS[a.status]}</Td>
                      <Td>{formatDateTime(a.claimed_at)}</Td>
                      <Td>{formatDateTime(a.completed_at)}</Td>
                      <Td>{a.max_scroll_pct}%</Td>
                      <Td>{Math.round(a.active_seconds / 60)} דק׳</Td>
                    </tr>
                  );
                })}
                {!assignments?.length ? <tr><Td className="text-muted">אין קוראים עדיין.</Td></tr> : null}
              </tbody>
            </Table>
          </section>

          <section>
            <h2 className="mb-2 font-semibold">יומן גישה לטקסט</h2>
            <Table>
              <thead><tr><Th>מי</Th><Th>פעולה</Th><Th>IP</Th><Th>מתי</Th></tr></thead>
              <tbody>
                {logs?.map((l) => (
                  <tr key={l.id}>
                    <Td>{(l.profiles as unknown as { display_name: string })?.display_name}</Td>
                    <Td>{l.action === "open" ? "פתיחה ראשונה" : "חזרה לקריאה"}</Td>
                    <Td><span dir="ltr">{l.ip ?? "—"}</span></Td>
                    <Td>{formatDateTime(l.created_at)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </section>
        </div>

        <aside className="space-y-4">
          {s.status === "pending_review" ? (
            <Card className="space-y-3 border-warn/50">
              <h2 className="font-semibold">אישור לפני כניסה לתור</h2>
              <form action={reviewSubmission}>
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="decision" value="approve" />
                <SubmitButton className="w-full" data-testid="approve">אישור והכנסה לתור</SubmitButton>
              </form>
              <form action={reviewSubmission} className="space-y-2 border-t border-line pt-3">
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="decision" value="reject" />
                <Field label="סיבת דחייה (תישלח לכותב/ת)" htmlFor="reason">
                  <Textarea id="reason" name="reason" rows={3} required />
                </Field>
                <SubmitButton variant="danger" size="sm" className="w-full">דחייה והחזר קרדיטים</SubmitButton>
              </form>
            </Card>
          ) : null}

          {s.status === "in_reading" ? (
            <>
              <Card className="space-y-3">
                <h2 className="font-semibold">שיבוץ קורא/ת ידני</h2>
                <form action={assignReader} className="space-y-2">
                  <input type="hidden" name="id" value={s.id} />
                  <Select name="reader_id" required aria-label="קורא/ת">
                    <option value="">בחירה…</option>
                    {eligible.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.display_name ?? c.username} {c.read_genres.includes(s.genre_id) ? "★" : ""}
                      </option>
                    ))}
                  </Select>
                  <p className="text-xs text-muted">★ = קורא/ת בז׳אנר הזה</p>
                  <Input name="reason" placeholder="הערה (לא חובה)" aria-label="הערה" />
                  <SubmitButton size="sm" className="w-full">שיבוץ</SubmitButton>
                </form>
              </Card>
              <Card className="space-y-3">
                <h2 className="font-semibold">הארכת מועד</h2>
                <form action={extendDeadline} className="space-y-2">
                  <input type="hidden" name="id" value={s.id} />
                  <Input type="datetime-local" name="deadline" defaultValue={defaultDeadline} required aria-label="תאריך יעד חדש" />
                  <Input name="reason" placeholder="סיבה" aria-label="סיבה" />
                  <SubmitButton size="sm" variant="outline" className="w-full">עדכון</SubmitButton>
                </form>
              </Card>
              <Card className="space-y-2">
                <h2 className="font-semibold">פתיחת הדוח עכשיו</h2>
                <p className="text-xs text-muted">סוגר את הפאנל עם מה שהתקבל. אם חסרים קוראים, הכותב/ת מקבל/ת זיכוי חלקי.</p>
                <form action={finalizeNow}>
                  <input type="hidden" name="id" value={s.id} />
                  <SubmitButton size="sm" variant="outline" className="w-full">לפתוח את הדוח</SubmitButton>
                </form>
              </Card>
            </>
          ) : null}

          {s.status === "report_ready" ? (
            <Button asChild className="w-full">
              <Link href={`/admin/submissions/${s.id}/report`}>צפייה בדוח</Link>
            </Button>
          ) : null}

          <Card className="space-y-2">
            <h2 className="font-semibold">זיכוי לכותב/ת</h2>
            <form action={refundSubmission} className="space-y-2">
              <input type="hidden" name="id" value={s.id} />
              <input type="hidden" name="author_id" value={author.id} />
              <Input type="number" name="amount" min={1} defaultValue={s.credit_cost} required aria-label="כמות קרדיטים" />
              <Input name="reason" placeholder="סיבה (חובה)" required aria-label="סיבה" />
              <SubmitButton size="sm" variant="outline" className="w-full">זיכוי</SubmitButton>
            </form>
            <p className="text-xs text-muted">החזר כספי יתווסף בשלב 2.</p>
          </Card>
          <p className="text-xs text-muted">נוצר {formatDate(s.created_at)} · מזהה <span dir="ltr" className="font-mono">{s.id.slice(0, 8)}</span></p>
        </aside>
      </div>
    </>
  );
}
