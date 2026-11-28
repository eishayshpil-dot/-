import { Badge } from "@/components/ui/card";

export const SUBMISSION_STATUS: Record<string, { label: string; tone: "neutral" | "accent" | "ok" | "warn" | "danger" }> = {
  pending_review: { label: "ממתין לאישור", tone: "warn" },
  rejected: { label: "לא אושר", tone: "danger" },
  in_reading: { label: "בקריאה", tone: "accent" },
  report_ready: { label: "הדוח מוכן", tone: "ok" },
};

export function SubmissionStatus({ status }: { status: string }) {
  const s = SUBMISSION_STATUS[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function FlashFromQuery({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return (
    <div role="status" className={`mb-4 rounded-xl border px-4 py-3 text-sm ${error ? "border-danger/30 bg-danger-soft" : "border-ok/30 bg-ok-soft"}`}>
      {error ?? ok}
    </div>
  );
}
