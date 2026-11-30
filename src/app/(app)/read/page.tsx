import Link from "next/link";
import { Clock, Coins, Users } from "lucide-react";
import { claimSubmission } from "@/app/actions/reading";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/card";
import { FlashFromQuery } from "@/components/status";
import { SubmitButton } from "@/components/ui/submit-button";
import { getSettings, requireMember } from "@/lib/session";
import { readingMinutes } from "@/lib/text";
import { Ribbon } from "@/components/ribbon";
import { OpenBook } from "@/components/art/illustrations";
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
          <h2 id="active-h" className="mb-3 font-display text-2xl">
            בקריאה עכשיו
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {active.map((a) => (
              <li key={a.id}>
                <Card className="relative ps-10">
                  <span className="absolute -top-1 start-4"><Ribbon height={64} width={12} /></span>
                  <h3 className="font-display text-lg">{a.submissions?.title}</h3>
                  <p className="mt-1 text-sm text-muted">
                    המקום שמור לכם {timeLeft(a.expires_at)}. קראתם {a.max_scroll_pct}% מהטקסט.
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
        <h2 id="queue-h" className="mb-3 font-display text-2xl">
          מחכים לקוראים
        </h2>
        {!adult ? (
          <EmptyState title="הקריאה בפאנל פתוחה מגיל 18">אפשר לעדכן שנת לידה בפרופיל.</EmptyState>
        ) : queue.length === 0 ? (
          <EmptyState title="התור ריק כרגע" art={<OpenBook />} action={<Button asChild variant="outline"><Link href="/profile">להוסיף ז׳אנרים</Link></Button>}>
            אין כרגע פתיחים בז׳אנרים שבחרת. כדאי להוסיף עוד ז׳אנרים או לחזור מחר.
          </EmptyState>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2" data-testid="queue">
            {queue.map((q) => (
              <li key={q.submission_id}>
                <Card className="relative flex h-full flex-col overflow-hidden pt-7">
                  <Badge tone="accent" className="self-start">{q.genre_name}</Badge>
                  <h3 className="mt-3 font-display text-2xl leading-tight">{q.title}</h3>
                  {q.blurb ? <p className="mt-2 font-serif text-base leading-relaxed text-ink/85">{q.blurb}</p> : null}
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
                  <p className="mt-1 text-xs text-muted">פתוח לקריאה עד {formatDate(q.deadline_at)}</p>
                  <form action={claimSubmission} className="mt-auto pt-4">
                    <input type="hidden" name="submission_id" value={q.submission_id} />
                    <SubmitButton className="w-full" pendingText="שומרים לך מקום…">
                      לקחת לקריאה
                    </SubmitButton>
                  </form>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {done.length ? (
        <section aria-labelledby="done-h" className="mt-12">
          <h2 id="done-h" className="mb-3 font-display text-2xl">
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
