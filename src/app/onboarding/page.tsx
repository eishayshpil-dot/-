import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/logo";
import { Card } from "@/components/ui/card";
import { getSession, getSettings } from "@/lib/session";
import { OnboardingForm } from "./onboarding-form";

export const metadata = { title: "ברוכים הבאים" };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ next?: string; invite?: string }> }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect("/login");
  if (profile?.onboarded_at) redirect("/read");
  const [{ data: genres }, settings, { next, invite }, { data: inv }] = await Promise.all([
    supabase.from("genres").select("id, name").eq("active", true).order("sort"),
    getSettings(supabase),
    searchParams,
    supabase.from("app_settings").select("value").eq("key", "invite_required").maybeSingle(),
  ]);
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-10">
      <Logo />
      <h1 className="mt-8 font-serif text-3xl font-bold">נעים להכיר</h1>
      <p className="mt-2 text-muted">כמה פרטים קצרים, ואפשר להתחיל לקרוא ולהגיש.</p>
      <Card className="mt-6 p-6">
        <OnboardingForm genres={genres ?? []} defaultName={profile?.display_name ?? ""} next={next} welcomeCredits={settings.welcomeCredits} invite={invite} inviteRequired={inv?.value === true} />
      </Card>
    </main>
  );
}
