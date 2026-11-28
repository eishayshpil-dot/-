import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSettings, requireMember } from "@/lib/session";
import type { TemplateSchema } from "@/lib/questionnaire";
import { QuestionnaireForm } from "./questionnaire-form";

export const metadata = { title: "שאלון" };

export default async function QuestionnairePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await requireMember();
  const { data: a } = await supabase
    .from("reading_assignments")
    .select("id, status, nda_accepted_at, submissions(title, genre_id, key_question)")
    .eq("id", id)
    .eq("reader_id", profile.id)
    .maybeSingle();
  if (!a) notFound();
  if (a.status === "completed") redirect(`/read/${id}/done`);
  if (a.status !== "claimed" || !a.nda_accepted_at) redirect(`/read/${id}`);
  const sub = a.submissions as unknown as { title: string; genre_id: number; key_question: string | null };
  const [{ data: tpl }, settings] = await Promise.all([supabase.rpc("template_for_genre", { p_genre: sub.genre_id }), getSettings(supabase)]);

  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-8">
      <Link href={`/read/${id}`} className="text-sm text-muted hover:text-ink">
        → חזרה לטקסט
      </Link>
      <h1 className="mt-3 font-serif text-3xl font-bold">כמה שאלות על ״{sub.title}״</h1>
      <p className="mt-2 text-muted">התשובות אנונימיות. הכותב/ת לא יידע/תדע מי כתב מה. כנות עדינה היא המתנה הכי טובה.</p>
      <div className="mt-6">
        <QuestionnaireForm assignmentId={id} schema={(tpl as { schema: TemplateSchema }).schema} keyQuestion={sub.key_question} minNote={settings.minNoteChars} />
      </div>
    </main>
  );
}
