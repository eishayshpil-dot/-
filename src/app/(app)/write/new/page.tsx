import { PageHeader } from "@/components/ui/card";
import { getSettings, requireMember } from "@/lib/session";
import { SubmissionForm } from "./submission-form";

export const metadata = { title: "הגשת פתיח" };

export default async function NewSubmissionPage() {
  const { supabase, profile } = await requireMember();
  const [{ data: genres }, { data: packages }, settings] = await Promise.all([
    supabase.from("genres").select("id, name").eq("active", true).order("sort"),
    supabase.from("packages").select("id, name, panel_size, credit_cost").eq("active", true).eq("speed", "standard").is("price_ils", null).order("sort"),
    getSettings(supabase),
  ]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="הגשת פתיח" subtitle="שלושה שלבים קצרים. אחרי אישור קצר, הפתיח נכנס לתור הקריאה." />
      <SubmissionForm
        genres={genres ?? []}
        packages={packages ?? []}
        balance={profile.credit_balance}
        minWords={settings.minWords}
        maxWords={settings.maxWords}
        readingReward={settings.readingReward}
      />
    </div>
  );
}
