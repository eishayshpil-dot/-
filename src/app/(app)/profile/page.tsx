import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { requireMember } from "@/lib/session";
import { ProfileForm } from "./profile-form";
import { PasswordForm } from "./password-form";

export const metadata = { title: "פרופיל" };

const LEVEL: Record<string, string> = { new: "בתחילת הדרך", active: "פעילות קבועה", verified: "קריאה מאומתת", lead: "קריאה מובילה" };

export default async function ProfilePage() {
  const { supabase, profile } = await requireMember();
  const [{ data: genres }, { count: reads }, { count: subs }, { data: rated }] = await Promise.all([
    supabase.from("genres").select("id, name").eq("active", true).order("sort"),
    supabase.from("reading_assignments").select("id", { count: "exact", head: true }).eq("reader_id", profile.id).eq("status", "completed"),
    supabase.from("submissions").select("id", { count: "exact", head: true }).eq("author_id", profile.id),
    supabase.from("responses").select("helpful").not("helpful", "is", null),
  ]);
  const helpful = (rated ?? []).filter((r) => r.helpful).length;
  const stats = [
    { label: "פתיחים שקראתי", value: reads ?? 0 },
    { label: "פתיחים שהגשתי", value: subs ?? 0 },
    { label: "ביקורות שדורגו מועילות", value: rated?.length ? `${helpful}/${rated.length}` : "—" },
    { label: "רמת קריאה", value: LEVEL[profile.reader_level] },
  ];
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={profile.display_name ?? "פרופיל"} subtitle={profile.username ? `שם משתמש: ${profile.username}` : undefined} />
      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <dt className="text-xs text-muted">{s.label}</dt>
            <dd className="mt-1 font-display text-2xl">{s.value}</dd>
          </Card>
        ))}
      </dl>
      <Card>
        <ProfileForm genres={genres ?? []} profile={profile} />
      </Card>
      <Card className="mt-6">
        <h2 className="mb-3 font-display text-xl">סיסמה</h2>
        <PasswordForm />
      </Card>
      <p className="mt-4 text-sm text-muted">
        קוד הקורא שלך (מופיע בסימן המים): <span dir="ltr" className="font-mono">{profile.reader_code}</span>
      </p>
      <form action={signOut} className="mt-6">
        <Button type="submit" variant="outline">
          יציאה
        </Button>
      </form>
    </div>
  );
}
