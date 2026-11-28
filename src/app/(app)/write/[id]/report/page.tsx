import { notFound } from "next/navigation";
import { ReportView } from "@/components/report/report-view";
import { requireMember } from "@/lib/session";
import { computeReport, type ReportInput } from "@/lib/report";

export const metadata = { title: "דוח" };

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await requireMember();
  const { data, error } = await supabase.rpc("get_report_data", { p_submission: id });
  if (error || !data) notFound();
  const input = data as ReportInput;
  const r = computeReport(input);
  const isAuthor = (await supabase.from("submissions").select("author_id").eq("id", id).single()).data?.author_id === profile.id;
  if (isAuthor) await supabase.rpc("track", { p_name: "report_viewed", p_props: { submission_id: id } });

  return <ReportView r={r} input={input} canRate={isAuthor} />;
}
