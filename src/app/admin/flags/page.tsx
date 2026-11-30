import Link from "next/link";
import { resolveFlag } from "@/app/actions/admin";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { ActionForm } from "@/components/admin/action-buttons";
import { FlashFromQuery } from "@/components/status";
import { requireAdmin } from "@/lib/session";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "דיווחים" };
const KIND: Record<string, string> = { leak: "דליפה", review_quality: "איכות ביקורת", other: "אחר" };

export default async function AdminFlags({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const flash = await searchParams;
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("flags")
    .select("id, kind, details, status, created_at, submission_id, submissions(title), profiles:reporter_id(id, display_name)")
    .eq("auto", false)
    .order("status")
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <>
      <FlashFromQuery {...flash} />
      <PageHeader title="דיווחים" subtitle="דיווחים שהגיעו ממשתמשים. סימונים אוטומטיים של ביקורות נמצאים בעמוד בקרת איכות." />
      {!data?.length ? (
        <EmptyState title="אין דיווחים" />
      ) : (
        <ul className="space-y-3">
          {data.map((f) => {
            const reporter = f.profiles as unknown as { id: string; display_name: string } | null;
            const sub = f.submissions as unknown as { title: string } | null;
            return (
              <li key={f.id}>
                <Card className={f.status === "open" ? "border-warn/50" : "opacity-70"}>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Badge tone={f.kind === "leak" ? "danger" : "warn"}>{KIND[f.kind]}</Badge>
                    <Badge tone={f.status === "open" ? "warn" : "neutral"}>{f.status === "open" ? "פתוח" : f.status === "resolved" ? "טופל" : "נדחה"}</Badge>
                    <span className="text-muted">{formatDateTime(f.created_at)}</span>
                    {reporter ? <Link href={`/admin/users/${reporter.id}`} className="text-accent hover:underline">{reporter.display_name}</Link> : null}
                    {sub && f.submission_id ? <Link href={`/admin/submissions/${f.submission_id}`} className="text-accent hover:underline">· {sub.title}</Link> : null}
                  </div>
                  <p className="mt-2 whitespace-pre-wrap">{f.details}</p>
                  {f.status === "open" ? (
                    <ActionForm
                      action={resolveFlag}
                      hidden={{ id: f.id }}
                      field="status"
                      className="mt-3 flex flex-wrap gap-2"
                      buttons={[
                        { value: "resolved", label: "סימון כטופל", variant: "default" },
                        { value: "dismissed", label: "דחייה" },
                      ]}
                    >
                      <Input name="reason" placeholder="הערה" className="h-9 max-w-xs" aria-label="הערה" />
                    </ActionForm>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
