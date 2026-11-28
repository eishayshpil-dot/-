import { notFound } from "next/navigation";
import { ReportView } from "@/components/report/report-view";
import { requireAdmin } from "@/lib/session";
import { computeReport, type ReportInput } from "@/lib/report";

export const metadata = { title: "דוח" };

export default async function AdminReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("get_report_data", { p_submission: id });
  if (error || !data) notFound();
  const input = data as ReportInput;
  return <ReportView r={computeReport(input)} input={input} canRate={false} backHref={`/admin/submissions/${id}`} />;
}
