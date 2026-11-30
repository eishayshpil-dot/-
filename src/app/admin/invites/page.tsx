import { createInvites, toggleInvite } from "@/app/actions/admin";
import { Table, Td, Th } from "@/components/admin/table";
import { Alert, Badge, Card, PageHeader } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FlashFromQuery } from "@/components/status";
import { requireAdmin } from "@/lib/session";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "קודי הזמנה" };

export default async function InvitesPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; created?: string }> }) {
  const flash = await searchParams;
  const { supabase } = await requireAdmin();
  const [{ data: codes }, { data: setting }] = await Promise.all([
    supabase.from("invite_codes").select("*").order("created_at", { ascending: false }).limit(300),
    supabase.from("app_settings").select("value").eq("key", "invite_required").maybeSingle(),
  ]);
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const created = flash.created?.split(",").filter(Boolean) ?? [];

  return (
    <>
      <FlashFromQuery ok={flash.ok} error={flash.error} />
      <PageHeader
        title="קודי הזמנה"
        subtitle={setting?.value === true ? "ההרשמה כרגע בהזמנה בלבד." : "ההרשמה כרגע פתוחה לכולם. אפשר לחייב קוד בעמוד ההגדרות."}
      />
      {created.length ? (
        <Alert tone="ok" className="mb-6">
          <p className="font-semibold">נוצרו {created.length} קודים. קישורי הזמנה להעתקה:</p>
          <ul className="mt-2 space-y-1 font-mono text-xs" dir="ltr">
            {created.map((c) => (
              <li key={c} data-testid="invite-link">{`${site}/login?invite=${c}`}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-3 lg:order-last">
          <h2 className="font-semibold">יצירת קודים</h2>
          <form action={createInvites} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="כמות" htmlFor="count"><Input id="count" name="count" type="number" min={1} max={200} defaultValue={10} required /></Field>
              <Field label="שימושים לקוד" htmlFor="max_uses"><Input id="max_uses" name="max_uses" type="number" min={1} defaultValue={1} required /></Field>
            </div>
            <Field label="קידומת" htmlFor="prefix" hint="למשל HOUSE לקוראי בית, WRITER לכותבים"><Input id="prefix" name="prefix" defaultValue="PILOT" dir="ltr" className="text-start uppercase" /></Field>
            <Field label="בונוס קרדיטים" htmlFor="bonus" hint="קוראי בית יכולים לקבל קרדיטים כדי להתחיל להגיש"><Input id="bonus" name="bonus" type="number" min={0} defaultValue={0} /></Field>
            <Field label="תוקף (לא חובה)" htmlFor="expires"><Input id="expires" name="expires" type="date" /></Field>
            <Field label="הערה" htmlFor="note"><Input id="note" name="note" placeholder="למשל: קבוצת כתיבה של רונית" /></Field>
            <SubmitButton className="w-full">יצירה</SubmitButton>
          </form>
        </Card>
        <div className="min-w-0 lg:col-span-2">
          <Table>
            <thead><tr><Th>קוד</Th><Th>הערה</Th><Th>שימושים</Th><Th>בונוס</Th><Th>תוקף</Th><Th>מצב</Th><Th></Th></tr></thead>
            <tbody>
              {codes?.map((c) => {
                const exhausted = c.uses >= c.max_uses;
                return (
                  <tr key={c.code}>
                    <Td><span className="font-mono" dir="ltr">{c.code}</span></Td>
                    <Td>{c.note ?? "—"}</Td>
                    <Td>{c.uses}/{c.max_uses}</Td>
                    <Td>{c.bonus_credits || "—"}</Td>
                    <Td>{formatDate(c.expires_at)}</Td>
                    <Td>{!c.active ? <Badge tone="danger">מושבת</Badge> : exhausted ? <Badge>נוצל</Badge> : <Badge tone="ok">פעיל</Badge>}</Td>
                    <Td>
                      <form action={toggleInvite}>
                        <input type="hidden" name="code" value={c.code} />
                        <input type="hidden" name="active" value={String(!c.active)} />
                        <SubmitButton size="sm" variant="ghost">{c.active ? "השבתה" : "הפעלה"}</SubmitButton>
                      </form>
                    </Td>
                  </tr>
                );
              })}
              {!codes?.length ? <tr><Td className="text-muted">עוד אין קודים.</Td></tr> : null}
            </tbody>
          </Table>
        </div>
      </div>
    </>
  );
}
