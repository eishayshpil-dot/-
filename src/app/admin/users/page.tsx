import Link from "next/link";
import { Table, Td, Th } from "@/components/admin/table";
import { Badge, PageHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/session";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "משתמשים" };
const LEVEL: Record<string, string> = { new: "חדש", active: "פעיל", verified: "מאומת", lead: "מוביל" };

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { supabase } = await requireAdmin();
  const { q } = await searchParams;
  let query = supabase.from("profiles").select("id, username, display_name, role, reader_level, credit_balance, reputation, created_at, suspended_at").order("created_at", { ascending: false }).limit(200);
  if (q) {
    const term = q.replace(/[%_,()]/g, "");
    query = query.or(`username.ilike.%${term}%,display_name.ilike.%${term}%`);
  }
  const { data } = await query;
  return (
    <>
      <PageHeader title="משתמשים" subtitle={`${data?.length ?? 0} תוצאות`} />
      <form className="mb-4 flex max-w-md gap-2">
        <Input name="q" defaultValue={q} placeholder="חיפוש לפי שם או שם משתמש" aria-label="חיפוש" />
        <Button variant="outline">חיפוש</Button>
      </form>
      <Table>
        <thead><tr><Th>שם</Th><Th>שם משתמש</Th><Th>תפקיד</Th><Th>רמה</Th><Th>קרדיטים</Th><Th>מוניטין</Th><Th>הצטרפות</Th></tr></thead>
        <tbody>
          {data?.map((u) => (
            <tr key={u.id} className="hover:bg-bg">
              <Td>
                <Link href={`/admin/users/${u.id}`} className="font-medium text-accent hover:underline">{u.display_name ?? "—"}</Link>
                {u.suspended_at ? <Badge tone="danger" className="ms-2">מושעה</Badge> : null}
              </Td>
              <Td>{u.username ?? "—"}</Td>
              <Td>{u.role === "admin" ? <Badge tone="accent">מנהל</Badge> : "חבר"}</Td>
              <Td>{LEVEL[u.reader_level]}</Td>
              <Td>{u.credit_balance}</Td>
              <Td>{u.reputation}</Td>
              <Td>{formatDate(u.created_at)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}
