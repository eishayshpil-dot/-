import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { CREDIT_REASON_LABEL, type CreditReason } from "@/lib/credits";
import { getSettings, requireMember } from "@/lib/session";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "קרדיטים" };

export default async function CreditsPage() {
  const { supabase, profile } = await requireMember();
  const [{ data: tx }, settings, { data: pkgs }] = await Promise.all([
    supabase.from("credit_transactions").select("id, amount, reason, note, created_at").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(100),
    getSettings(supabase),
    supabase.from("packages").select("credit_cost").eq("active", true).order("credit_cost").limit(1),
  ]);
  const cheapest = pkgs?.[0]?.credit_cost ?? 5;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="קרדיטים" />
      <Card className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted">היתרה שלך</p>
          <p className="font-serif text-5xl font-bold" data-testid="balance">
            {profile.credit_balance}
          </p>
        </div>
        <div className="text-sm leading-relaxed text-muted">
          <p>קריאה ושאלון מלא: +{settings.readingReward}</p>
          <p>ביקורת שדורגה מועילה: +{settings.helpfulBonus}</p>
          <p>הגשת פתיח: −{cheapest} ומעלה</p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <Button asChild className="flex-1">
            <Link href="/read">לצבור בקריאה</Link>
          </Button>
          <Button asChild variant="outline" className="flex-1" disabled={profile.credit_balance < cheapest}>
            <Link href="/write/new">להגיש</Link>
          </Button>
        </div>
      </Card>
      <h2 className="mb-3 text-lg font-semibold">היסטוריה</h2>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-paper">
        {(tx ?? []).map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="font-medium">{CREDIT_REASON_LABEL[t.reason as CreditReason]}</p>
              <p className="truncate text-sm text-muted">
                {t.note ? `${t.note} · ` : ""}
                {formatDateTime(t.created_at)}
              </p>
            </div>
            <span dir="ltr" className={`font-semibold ${t.amount > 0 ? "text-ok" : "text-danger"}`}>
              {t.amount > 0 ? `+${t.amount}` : t.amount}
            </span>
          </li>
        ))}
        {!tx?.length ? <li className="px-4 py-6 text-center text-muted">עוד אין תנועות.</li> : null}
      </ul>
    </div>
  );
}
