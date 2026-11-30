import { Table, Td, Th } from "@/components/admin/table";
import { PageHeader } from "@/components/ui/card";
import { requireAdmin } from "@/lib/session";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "יומן פעולות" };

const ACTION: Record<string, string> = {
  "submission.approve": "אישור פתיח",
  "submission.reject": "דחיית פתיח",
  "submission.assign_reader": "שיבוץ קורא",
  "submission.extend_deadline": "הארכת מועד",
  "submission.finalize": "פתיחת דוח ידנית",
  "credits.adjust": "עדכון קרדיטים",
  "user.update": "עדכון משתמש",
  "flag.resolve": "טיפול בדיווח",
  "quality.approve": "אישור ביקורת מסומנת",
  "quality.reject": "דחיית ביקורת ושלילת קרדיט",
  "quality.warn": "אזהרה לקורא/ת",
  "invites.create": "יצירת קודי הזמנה",
  "invites.enable": "הפעלת קוד הזמנה",
  "invites.disable": "השבתת קוד הזמנה",
  "settings.update": "שינוי הגדרה",
  "user.password_reset": "איפוס סיסמה",
};

export default async function AuditPage() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("admin_audit_log").select("*, profiles:admin_id(display_name)").order("created_at", { ascending: false }).limit(300);
  return (
    <>
      <PageHeader title="יומן פעולות" subtitle="כל פעולה של מנהל/ת נשמרת כאן עם מצב לפני ואחרי." />
      <Table>
        <thead><tr><Th>מתי</Th><Th>מי</Th><Th>פעולה</Th><Th>יעד</Th><Th>לפני → אחרי</Th><Th>סיבה</Th></tr></thead>
        <tbody>
          {data?.map((l) => (
            <tr key={l.id}>
              <Td className="whitespace-nowrap">{formatDateTime(l.created_at)}</Td>
              <Td>{(l.profiles as { display_name: string } | null)?.display_name ?? "—"}</Td>
              <Td>{ACTION[l.action] ?? l.action}</Td>
              <Td><span className="font-mono text-xs" dir="ltr">{l.target_table}/{String(l.target_id).slice(0, 8)}</span></Td>
              <Td><code className="text-xs" dir="ltr">{l.before ? JSON.stringify(l.before) : "—"} → {l.after ? JSON.stringify(l.after) : "—"}</code></Td>
              <Td>{l.reason ?? "—"}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}
