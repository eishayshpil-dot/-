import Link from "next/link";
import { Clock, Coins, Users } from "lucide-react";
import { claimSubmission } from "@/app/actions/reading";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/card";
import { FlashFromQuery } from "@/components/status";
import { SubmitButton } from "@/components/ui/submit-button";
import { getSettings, requireMember } from "@/lib/session";
import { readingMinutes } from "@/lib/text";
import { formatDate, timeLeft } from "@/lib/utils";

export const metadata = { title: "תור הקריאה" };

type QueueRow = { submission_id: string; title: string; genre_name: string; blurb: string | null; audience: string | null; word_count: number; deadline_at: string; reward: number; open_slots: number };
type Mine = { id: string; status: string; expires_at: string; completed_at: string | null; max_scroll_pct: number; submissions: { title: string; word_count: number } | null };

export default async function ReadPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { supabase, profile } = await requireMember();
  const { error } = await searchParams;
  const adult = profile.birth_year !== null && new Date().getFullYear() - profile.birth_year >= 18;
  const [queueRes, mineRes, settings] = await Promise.all([
    adult ? supabase.rpc("get_queue") : Promise.resolve({ data: [] as QueueRow[] }),
    supabase
      .from("reading_assignments")
      .select("id, status, expires_at, completed_at, max_scroll_pct, submissions(title, word_count)")
      .eq("reader_id", profile.id)
      .in("status", ["claimed", "completed"])
      .order("claimed_at", { ascending: false })
      .limit(20)
      .returns<Mine[]>(),
    getSettings(supabase),
  ]);
  const queue = (queueRes.data ?? []) as QueueRow[];
  const active = (mineRes.data ?? []).filter((m) => m.status === "claimed");
  const done = (mineRes.data ?? []).filter((m) => m.status === "completed");

  return (
    <>
      <PageHeader title="תור הקריאה" subtitle={`כל קריאה ושאלון מלא מזכים ב-${settings.readingReward} קרדיט. שמירת מקום ל-${settings.claimHours} שעות.`} />
      <FlashFromQuery error={error} />

      {active.length ? (
        <section aria-labelledby="active-h" className="mb-8">
          <h2 id="active-h" className="mb-3 text-lg font-semibold">
            בקריאה עכשיו
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {active.map((a) => (
              <li key={a.id}>
                <Card className="border-accent/40">
                  <h3 className="font-serif text-lg font-bold">{a.submissions?.title}</h3>
                  <p className="mt-1 text-sm text-muted">
                    המקום שמור לך {timeLeft(a.expires_at)} · נקרא {a.max_scroll_pct}%
                  </p>
                  <Button asChild size="sm" className="mt-3">
                    <Link href={`/read/${a.id}`}>להמשיך לקרוא</Link>
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="queue-h">
        <h2 id="queue-h" className="mb-3 text-lg font-semibold">
          מחכים לקוראים
        </h2>
        {!adult ? (
          <EmptyState title="הקריאה בפאנל פתוחה מגיל 18">אפשר לעדכן שנת לידה בפרופיל.</EmptyState>
        ) : queue.length === 0 ? (
          <EmptyState title="התור ריק כרגע" action={<Button asChild variant="outline"><Link href="/profile">להוסיף ז׳אנרים</Link></Button>}>
            אין כרגע פתיחים בז׳אנרים שבחרת. כדאי להוסיף עוד ז׳אנרים או לחזור מחר.
          </EmptyState>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2" data-testid="queue">
            {queue.map((q) => (
              <li key={q.submission_id}>
                <Card className="flex h-full flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-serif text-xl font-bold">{q.title}</h3>
                    <Badge tone="accent">{q.genre_name}</Badge>
                  </div>
                  {q.blurb ? <p className="mt-2 text-sm leading-relaxed text-muted">{q.blurb}</p> : null}
                  <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                    <li className="flex items-center gap-1">
                      <Clock className="size-4" aria-hidden /> כ-{readingMinutes(q.word_count)} דק׳
                    </li>
                    <li className="flex items-center gap-1">
                      <Coins className="size-4" aria-hidden /> +{q.reward} קרדיט
                    </li>
                    <li className="flex items-center gap-1">
                      <Users className="size-4" aria-hidden /> {q.open_slots === 1 ? "מקום אחרון" : `${q.open_slots} מקומות`}
                    </li>
                  </ul>
                  <p className="mt-1 text-xs text-muted">יעד: {formatDate(q.deadline_at)}</p>
                  <form action={claimSubmission} className="mt-auto pt-4">
                    <input type="hidden" name="submission_id" value={q.submission_id} />
                    <SubmitButton className="w-full" pendingText="שומרים לך מקום…">
                      אני לוקח/ת
                    </SubmitButton>
                  </form>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {done.length ? (
        <section aria-labelledby="done-h" className="mt-10">
          <h2 id="done-h" className="mb-3 text-lg font-semibold">
            קראת לאחרונה
          </h2>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-paper">
            {done.map((d) => (
              <li key={d.id} className="flex justify-between px-4 py-3 text-sm">
                <span>{d.submissions?.title ?? "פתיח שנמחק"}</span>
                <span className="text-muted">{formatDate(d.completed_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
