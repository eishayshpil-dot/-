import { updateSetting } from "@/app/actions/admin";
import { Card, PageHeader } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FlashFromQuery } from "@/components/status";
import { requireAdmin } from "@/lib/session";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "הגדרות" };

const GROUPS: { title: string; keys: string[] }[] = [
  { title: "הרשמה", keys: ["invite_required", "auto_approve"] },
  { title: "כלכלת קרדיטים", keys: ["welcome_credits", "reading_reward", "helpful_bonus"] },
  { title: "הגשה וקריאה", keys: ["min_words", "max_words", "claim_hours", "deadline_days", "max_active_claims", "min_note_chars"] },
  { title: "בקרת איכות", keys: ["qc_max_wpm", "qc_min_scroll_pct"] },
  { title: "יעדי הפיילוט", keys: ["pilot_target_fill_days", "pilot_target_change_pct", "pilot_target_resubmit_pct", "pilot_target_flag_pct"] },
];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const flash = await searchParams;
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("app_settings").select("*");
  const byKey = new Map((data ?? []).map((r) => [r.key, r]));
  return (
    <>
      <FlashFromQuery {...flash} />
      <PageHeader title="הגדרות" subtitle="כל שינוי נשמר ביומן הפעולות. שינוי חל מיד על פעולות חדשות, ולא משנה הגשות קיימות." />
      <div className="space-y-6">
        {GROUPS.map((g) => (
          <Card key={g.title}>
            <h2 className="mb-3 font-semibold">{g.title}</h2>
            <ul className="divide-y divide-line">
              {g.keys.map((k) => {
                const s = byKey.get(k);
                if (!s) return null;
                const isBool = typeof s.value === "boolean";
                return (
                  <li key={k} className="py-3">
                    <form action={updateSetting} className="flex flex-wrap items-center gap-3">
                      <input type="hidden" name="key" value={k} />
                      <input type="hidden" name="kind" value={isBool ? "bool" : "number"} />
                      <label htmlFor={`s-${k}`} className="min-w-56 flex-1 text-sm">
                        <span className="font-medium">{s.description}</span>
                        <span className="block text-xs text-muted" dir="ltr">{k} · {formatDateTime(s.updated_at)}</span>
                      </label>
                      {isBool ? (
                        <Select id={`s-${k}`} name="value" defaultValue={String(s.value)} className="h-9 w-28">
                          <option value="true">כן</option>
                          <option value="false">לא</option>
                        </Select>
                      ) : (
                        <Input id={`s-${k}`} name="value" type="number" defaultValue={Number(s.value)} className="h-9 w-28" />
                      )}
                      <Input name="reason" placeholder="סיבה" className="h-9 w-40" aria-label={`סיבה לשינוי ${s.description}`} />
                      <SubmitButton size="sm" variant="outline">שמירה</SubmitButton>
                    </form>
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
