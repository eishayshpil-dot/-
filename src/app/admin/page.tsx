import { Card, PageHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "דשבורד" };

type Stats = {
  submissions_day: number; submissions_week: number; submissions_month: number; submissions_range: number;
  pending_review: number; in_reading: number; completion_rate: number | null; avg_hours_to_report: number | null;
  active_readers_30d: number; returning_writers: number; total_users: number; open_flags: number;
  continue_by_genre: { genre: string; responses: number; continue_pct: number }[];
  daily: { day: string; submissions: number; readings: number }[];
};

const iso = (d: Date) => d.toISOString().slice(0, 10);

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const to = sp.to ? new Date(sp.to) : new Date();
  const from = sp.from ? new Date(sp.from) : new Date(Date.now() - 29 * 86_400_000);
  const toEnd = new Date(to);
  toEnd.setHours(23, 59, 59, 999);
  const { data } = await supabase.rpc("admin_stats", { p_from: from.toISOString(), p_to: toEnd.toISOString() });
  const s = data as Stats;
  const maxDaily = Math.max(1, ...s.daily.map((d) => Math.max(d.submissions, d.readings)));

  const tiles = [
    { label: "פתיחים היום / שבוע / חודש", value: `${s.submissions_day} / ${s.submissions_week} / ${s.submissions_month}` },
    { label: "ממתינים לאישור", value: s.pending_review, warn: s.pending_review > 0 },
    { label: "בקריאה כרגע", value: s.in_reading },
    { label: "אחוז השלמת קריאות", value: s.completion_rate !== null ? `${s.completion_rate}%` : "—" },
    { label: "זמן ממוצע עד דוח", value: s.avg_hours_to_report !== null ? `${s.avg_hours_to_report} ש׳` : "—" },
    { label: "קוראים פעילים (30 יום)", value: s.active_readers_30d },
    { label: "כותבים חוזרים", value: s.returning_writers },
    { label: "דיווחים פתוחים", value: s.open_flags, warn: s.open_flags > 0 },
  ];

  return (
    <>
      <PageHeader
        title="דשבורד"
        subtitle={`${s.total_users} משתמשים · ${s.submissions_range} פתיחים בטווח`}
        action={
          <form className="flex flex-wrap items-end gap-2 text-sm">
            <label>
              <span className="block text-xs text-muted">מתאריך</span>
              <Input type="date" name="from" defaultValue={iso(from)} className="h-9 w-40" />
            </label>
            <label>
              <span className="block text-xs text-muted">עד תאריך</span>
              <Input type="date" name="to" defaultValue={iso(to)} className="h-9 w-40" />
            </label>
            <Button size="sm" variant="outline">
              סינון
            </Button>
          </form>
        }
      />
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label} className={`p-4 ${t.warn ? "border-warn/50 bg-warn-soft" : ""}`}>
            <dt className="text-xs text-muted">{t.label}</dt>
            <dd className="mt-1 text-2xl font-bold">{t.value}</dd>
          </Card>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted">הכנסות ותשלומים יתווספו בשלב 2 (הפיילוט עובד בקרדיטים בלבד).</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          <h2 className="font-semibold">פעילות יומית</h2>
          <ul className="mt-2 flex gap-4 text-xs text-muted" aria-hidden>
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-accent" /> פתיחים חדשים</li>
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-ok/70" /> קריאות שהושלמו</li>
          </ul>
          <div className="mt-4 flex h-44 items-end gap-[3px]" role="img" aria-label="גרף פעילות יומית: פתיחים חדשים וקריאות שהושלמו לפי יום">
            {s.daily.map((d) => (
              <div key={d.day} className="group relative flex h-full flex-1 items-end gap-px" title={`${d.day}: ${d.submissions} פתיחים, ${d.readings} קריאות`}>
                <div className="flex-1 rounded-t-sm bg-accent" style={{ height: `${(d.submissions / maxDaily) * 100}%` }} />
                <div className="flex-1 rounded-t-sm bg-ok/70" style={{ height: `${(d.readings / maxDaily) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-xs text-muted">
            <span>{s.daily[0]?.day}</span>
            <span>{s.daily.at(-1)?.day}</span>
          </div>
        </Card>
        <Card>
          <h2 className="font-semibold">״המשיכו לקרוא״ לפי ז׳אנר</h2>
          <ul className="mt-4 space-y-3">
            {s.continue_by_genre.map((g) => (
              <li key={g.genre}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>{g.genre}</span>
                  <span>
                    <strong>{g.continue_pct}%</strong> <span className="text-muted">({g.responses})</span>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-line">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${g.continue_pct}%` }} />
                </div>
              </li>
            ))}
            {!s.continue_by_genre.length ? <li className="text-sm text-muted">אין עדיין תגובות בטווח.</li> : null}
          </ul>
        </Card>
      </div>
    </>
  );
}
