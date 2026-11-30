import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { FlashFromQuery, SubmissionStatus } from "@/components/status";
import { requireMember } from "@/lib/session";
import { formatDate, timeLeft } from "@/lib/utils";
import { ManuscriptStack } from "@/components/art/illustrations";

export const metadata = { title: "הפתיחים שלי" };

type Row = {
  id: string; title: string; status: string; panel_size: number; readers_completed: number;
  deadline_at: string | null; created_at: string; report_ready_at: string | null; genres: { name: string } | null;
};

export default async function WritePage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { supabase, profile } = await requireMember();
  const { deleted } = await searchParams;
  const { data } = await supabase
    .from("submissions")
    .select("id, title, status, panel_size, readers_completed, deadline_at, created_at, report_ready_at, genres(name)")
    .eq("author_id", profile.id)
    .order("created_at", { ascending: false })
    .returns<Row[]>();
  const rows = data ?? [];

  return (
    <>
      <PageHeader
        title="הפתיחים שלי"
        subtitle={`יתרה: ${profile.credit_balance} קרדיטים`}
        action={
          <Button asChild>
            <Link href="/write/new">
              <Plus aria-hidden /> פתיח חדש
            </Link>
          </Button>
        }
      />
      <FlashFromQuery ok={deleted ? "הפתיח נמחק, כולל הטקסט." : undefined} />
      {rows.length === 0 ? (
        <EmptyState title="עוד לא הגשתם פתיח" art={<ManuscriptStack />} action={<Button asChild><Link href="/write/new">להגיש את הפתיח הראשון</Link></Button>}>
          הגשה ראשונה עלינו. אחרי שהפאנל יקרא, תקבלו דוח עם כל מה שהקוראים הרגישו.
        </EmptyState>
      ) : (
        <ul className="grid gap-3">
          {rows.map((s) => (
            <li key={s.id}>
              <Link href={s.status === "report_ready" ? `/write/${s.id}/report` : `/write/${s.id}`} className="block">
                <Card className="transition-colors hover:border-accent/50">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-2xl">{s.title}</h2>
                      <p className="mt-0.5 text-sm text-muted">
                        {s.genres?.name}, הוגש ב-{formatDate(s.created_at)}
                      </p>
                    </div>
                    <SubmissionStatus status={s.status} />
                  </div>
                  {s.status === "in_reading" ? (
                    <div className="mt-4">
                      <div className="mb-1 flex justify-between text-sm">
                        <span>
                          {s.readers_completed} מתוך {s.panel_size} קוראים סיימו
                        </span>
                        {s.deadline_at ? <span className="text-muted">יעד: {timeLeft(s.deadline_at)}</span> : null}
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={s.panel_size} aria-valuenow={s.readers_completed} aria-label="התקדמות הפאנל">
                        <div className="h-full rounded-full bg-accent" style={{ width: `${(s.readers_completed / s.panel_size) * 100}%` }} />
                      </div>
                    </div>
                  ) : null}
                  {s.status === "report_ready" ? <p className="mt-3 text-sm font-semibold text-accent">לצפייה בדוח</p> : null}
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
