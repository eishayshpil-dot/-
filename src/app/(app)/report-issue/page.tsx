import { Card, PageHeader } from "@/components/ui/card";
import { requireMember } from "@/lib/session";
import { ReportForm } from "./report-form";

export const metadata = { title: "דיווח על דליפה או הפרה" };

export default async function ReportIssuePage() {
  const { supabase, profile } = await requireMember();
  const { data } = await supabase.from("submissions").select("id, title").eq("author_id", profile.id).order("created_at", { ascending: false });
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="דיווח על דליפה או הפרה" subtitle="כל דיווח מגיע ישירות לצוות ונבדק בסודיות." />
      <Card>
        <ReportForm submissions={data ?? []} />
      </Card>
    </div>
  );
}
