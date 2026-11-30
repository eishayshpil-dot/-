import Link from "next/link";
import { notFound } from "next/navigation";
import { adjustCredits, updateUser } from "@/app/actions/admin";
import { Table, Td, Th } from "@/components/admin/table";
import { Badge, Card, PageHeader } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FlashFromQuery, SubmissionStatus } from "@/components/status";
import { CREDIT_REASON_LABEL, type CreditReason } from "@/lib/credits";
import { requireAdmin } from "@/lib/session";
import { formatDate, formatDateTime } from "@/lib/utils";
import { ResetPassword } from "./reset-password";

export const metadata = { title: "משתמש" };

export default async function AdminUser({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [{ id }, flash] = await Promise.all([params, searchParams]);
  const { supabase, profile: me } = await requireAdmin();
  const { data: u } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!u) notFound();
  const [{ data: tx }, { data: subs }, { data: reads }, { data: genres }, { data: ndas }] = await Promise.all([
    supabase.from("credit_transactions").select("id, amount, reason, note, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("submissions").select("id, title, status, created_at").eq("author_id", id).order("created_at", { ascending: false }),
    supabase.from("reading_assignments").select("id, status, claimed_at, completed_at, submissions(id, title)").eq("reader_id", id).order("claimed_at", { ascending: false }).limit(50),
    supabase.from("genres").select("id, name"),
    supabase.from("nda_acceptances").select("id, scope, ip, accepted_at").eq("user_id", id).order("accepted_at", { ascending: false }).limit(20),
  ]);
  const gname = (ids: number[]) => ids.map((i) => genres?.find((g) => g.id === i)?.name).filter(Boolean).join(", ") || "—";

  return (
    <>
      <FlashFromQuery {...flash} />
      <Link href="/admin/users" className="text-sm text-muted hover:text-ink">→ כל המשתמשים</Link>
      <PageHeader
        title={u.display_name ?? u.username ?? "משתמש"}
        subtitle={u.username ? `שם משתמש: ${u.username}` : undefined}
        action={
          <div className="flex gap-2">
            {u.role === "admin" ? <Badge tone="accent">מנהל</Badge> : null}
            {u.suspended_at ? <Badge tone="danger">מושעה</Badge> : null}
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card>
            <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <div><dt className="text-muted">קרדיטים</dt><dd className="text-2xl font-bold">{u.credit_balance}</dd></div>
              <div><dt className="text-muted">מוניטין</dt><dd className="text-2xl font-bold">{u.reputation}</dd></div>
              <div><dt className="text-muted">שנת לידה</dt><dd className="text-2xl font-bold">{u.birth_year ?? "—"}</dd></div>
              <div><dt className="text-muted">קוד קורא</dt><dd className="font-mono text-2xl font-bold" dir="ltr">{u.reader_code}</dd></div>
            </dl>
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
              <dt className="text-muted">קורא/ת</dt><dd>{gname(u.read_genres)}</dd>
              <dt className="text-muted">כותב/ת</dt><dd>{gname(u.write_genres)}</dd>
              <dt className="text-muted">הצטרפות</dt><dd>{formatDate(u.created_at)}</dd>
              {u.suspended_at ? (<><dt className="text-muted">השעיה</dt><dd>{formatDate(u.suspended_at)} · {u.suspended_reason}</dd></>) : null}
            </dl>
          </Card>

          <section>
            <h2 className="mb-2 font-semibold">פתיחים שהגיש/ה</h2>
            <Table>
              <thead><tr><Th>כותרת</Th><Th>סטטוס</Th><Th>הוגש</Th></tr></thead>
              <tbody>
                {subs?.map((s) => (
                  <tr key={s.id}><Td><Link href={`/admin/submissions/${s.id}`} className="text-accent hover:underline">{s.title}</Link></Td><Td><SubmissionStatus status={s.status} /></Td><Td>{formatDate(s.created_at)}</Td></tr>
                ))}
                {!subs?.length ? <tr><Td className="text-muted">אין.</Td></tr> : null}
              </tbody>
            </Table>
          </section>

          <section>
            <h2 className="mb-2 font-semibold">קריאות</h2>
            <Table>
              <thead><tr><Th>פתיח</Th><Th>סטטוס</Th><Th>נלקח</Th><Th>הושלם</Th></tr></thead>
              <tbody>
                {reads?.map((r) => {
                  const s = r.submissions as unknown as { id: string; title: string } | null;
                  return (
                    <tr key={r.id}><Td>{s ? <Link href={`/admin/submissions/${s.id}`} className="text-accent hover:underline">{s.title}</Link> : "—"}</Td><Td>{r.status}</Td><Td>{formatDateTime(r.claimed_at)}</Td><Td>{formatDateTime(r.completed_at)}</Td></tr>
                  );
                })}
                {!reads?.length ? <tr><Td className="text-muted">אין.</Td></tr> : null}
              </tbody>
            </Table>
          </section>

          <section>
            <h2 className="mb-2 font-semibold">תנועות קרדיטים</h2>
            <Table>
              <thead><tr><Th>סוג</Th><Th>הערה</Th><Th>סכום</Th><Th>מתי</Th></tr></thead>
              <tbody>
                {tx?.map((t) => (
                  <tr key={t.id}><Td>{CREDIT_REASON_LABEL[t.reason as CreditReason]}</Td><Td>{t.note}</Td><Td><span dir="ltr" className={t.amount > 0 ? "text-ok" : "text-danger"}>{t.amount > 0 ? `+${t.amount}` : t.amount}</span></Td><Td>{formatDateTime(t.created_at)}</Td></tr>
                ))}
              </tbody>
            </Table>
          </section>

          <section>
            <h2 className="mb-2 font-semibold">אישורי סודיות</h2>
            <Table>
              <thead><tr><Th>היקף</Th><Th>IP</Th><Th>מתי</Th></tr></thead>
              <tbody>
                {ndas?.map((n) => (
                  <tr key={n.id}><Td>{n.scope === "signup" ? "הרשמה" : "לפני קריאה"}</Td><Td><span dir="ltr">{n.ip ?? "—"}</span></Td><Td>{formatDateTime(n.accepted_at)}</Td></tr>
                ))}
              </tbody>
            </Table>
          </section>
        </div>

        <aside className="space-y-4">
          <Card className="space-y-3">
            <h2 className="font-semibold">עדכון קרדיטים</h2>
            <form action={adjustCredits} className="space-y-2">
              <input type="hidden" name="user_id" value={u.id} />
              <Field label="סכום (שלילי להפחתה)" htmlFor="amount">
                <Input id="amount" name="amount" type="number" required />
              </Field>
              <Field label="סיבה (נשמרת ביומן)" htmlFor="credit-reason">
                <Input id="credit-reason" name="reason" required />
              </Field>
              <SubmitButton size="sm" className="w-full" data-testid="adjust-credits">עדכון</SubmitButton>
            </form>
          </Card>
          <Card className="space-y-3">
            <h2 className="font-semibold">שכחו סיסמה?</h2>
            <ResetPassword userId={u.id} />
          </Card>
          <Card className="space-y-3">
            <h2 className="font-semibold">תפקיד, רמה והשעיה</h2>
            <form action={updateUser} className="space-y-2">
              <input type="hidden" name="user_id" value={u.id} />
              <Field label="תפקיד" htmlFor="role">
                <Select id="role" name="role" defaultValue={u.role} disabled={u.id === me.id}>
                  <option value="member">חבר/ה</option>
                  <option value="admin">מנהל/ת</option>
                </Select>
              </Field>
              <Field label="רמת קורא/ת" htmlFor="reader_level" hint="״מאומת״ = אימות קורא ידני">
                <Select id="reader_level" name="reader_level" defaultValue={u.reader_level}>
                  <option value="new">חדש/ה</option>
                  <option value="active">פעיל/ה</option>
                  <option value="verified">מאומת/ת</option>
                  <option value="lead">מוביל/ה</option>
                </Select>
              </Field>
              <Field label="השעיה" htmlFor="suspend">
                <Select id="suspend" name="suspend" defaultValue="" disabled={u.id === me.id}>
                  <option value="">ללא שינוי</option>
                  <option value="yes">להשעות</option>
                  <option value="no">לבטל השעיה</option>
                </Select>
              </Field>
              <Field label="סיבה" htmlFor="user-reason">
                <Input id="user-reason" name="reason" />
              </Field>
              <SubmitButton size="sm" variant="outline" className="w-full">שמירה</SubmitButton>
            </form>
          </Card>
        </aside>
      </div>
    </>
  );
}
