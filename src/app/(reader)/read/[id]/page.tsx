import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { acceptReadingNda } from "@/app/actions/reading";
import { Reader } from "@/components/reader/reader";
import { Alert, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { clientMeta, requireMember } from "@/lib/session";
import { readingMinutes } from "@/lib/text";
import { timeLeft } from "@/lib/utils";

export const metadata = { title: "קריאה", robots: { index: false } };

export default async function ReadingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const [{ id }, { error }] = await Promise.all([params, searchParams]);
  const { supabase, profile } = await requireMember();
  const { data: a } = await supabase
    .from("reading_assignments")
    .select("id, status, expires_at, nda_accepted_at, max_scroll_pct, submission_id, submissions(title, word_count, genres(name))")
    .eq("id", id)
    .eq("reader_id", profile.id)
    .maybeSingle();
  if (!a) notFound();
  const sub = a.submissions as unknown as { title: string; word_count: number; genres: { name: string } | null } | null;

  if (a.status === "completed") redirect(`/read/${id}/done`);
  if (a.status !== "claimed") {
    return (
      <Shell>
        <Card className="text-center">
          <p className="font-serif text-2xl">הקריאה הזו נסגרה</p>
          <p className="mt-2 text-muted">{a.status === "expired" ? "זמן שמירת המקום עבר והפתיח חזר לתור." : "הפאנל של הפתיח הזה נסגר."}</p>
          <Button asChild className="mt-5">
            <Link href="/read">לתור הקריאה</Link>
          </Button>
        </Card>
      </Shell>
    );
  }

  if (!a.nda_accepted_at) {
    return (
      <Shell>
        <Card className="space-y-4">
          <ShieldCheck className="size-8 text-accent" aria-hidden />
          <h1 className="font-serif text-2xl font-bold">לפני שמתחילים: {sub?.title}</h1>
          <p className="text-muted">
            {sub?.genres?.name} · כ-{readingMinutes(sub?.word_count ?? 0)} דקות קריאה · המקום שמור לך {timeLeft(a.expires_at)}
          </p>
          <p className="leading-relaxed">
            הטקסט הזה הוא עבודה שעוד לא פורסמה, והכותב/ת סומכים עליכם. כל מסך מסומן בקוד הקורא האישי שלכם (<span dir="ltr" className="font-mono">{profile.reader_code}</span>),
            וכל פתיחה של הטקסט נרשמת.
          </p>
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <form action={acceptReadingNda} className="space-y-4">
            <input type="hidden" name="assignment_id" value={a.id} />
            <label className="flex items-start gap-3 rounded-xl border border-line bg-bg p-4 text-sm leading-relaxed">
              <input type="checkbox" name="agree" required className="mt-1 size-5 shrink-0 accent-[var(--accent)]" />
              <span>אני מתחייב/ת לא להעתיק, לצלם, לשמור, לשתף או לפרסם את הטקסט או חלקים ממנו, ולהשתמש בו רק כדי לתת משוב במסגרת פתיח.</span>
            </label>
            <SubmitButton size="lg" className="w-full">
              מאשר/ת, אפשר להתחיל לקרוא
            </SubmitButton>
          </form>
        </Card>
      </Shell>
    );
  }

  const meta = await clientMeta();
  const { error: openErr } = await supabase.rpc("open_reading", { p_assignment: a.id, p_ip: meta.ip });
  if (openErr) redirect(`/read?error=${encodeURIComponent("לא הצלחנו לפתוח את הקריאה.")}`);

  const [{ data: paragraphs }, { data: drop }, { data: hls }] = await Promise.all([
    supabase.from("submission_paragraphs").select("idx, body").eq("submission_id", a.submission_id).order("idx"),
    supabase.from("dropoff_marks").select("paragraph_idx").eq("assignment_id", a.id).maybeSingle(),
    supabase.from("highlights").select("id, paragraph_idx, start_offset, end_offset, reaction, note").eq("assignment_id", a.id),
  ]);

  return (
    <Reader
      assignmentId={a.id}
      title={sub?.title ?? ""}
      paragraphs={paragraphs ?? []}
      initialDropoff={drop?.paragraph_idx ?? null}
      initialHighlights={hls ?? []}
      initialScroll={a.max_scroll_pct}
      readerCode={profile.reader_code}
    />
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-10">
      <Link href="/read" className="mb-4 text-sm text-muted hover:text-ink">
        → לתור הקריאה
      </Link>
      {children}
    </main>
  );
}
