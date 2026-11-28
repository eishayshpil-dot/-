import Link from "next/link";
import { Table, Td, Th } from "@/components/admin/table";
import { PageHeader } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { SUBMISSION_STATUS, SubmissionStatus } from "@/components/status";
import { requireAdmin } from "@/lib/session";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "פתיחים" };

type Row = {
  id: string; title: string; status: string; panel_size: number; readers_completed: number; created_at: string; deadline_at: string | null; word_count: number;
  genres: { name: string } | null; packages: { name: string } | null; profiles: { display_name: string | null; email: string | null } | null;
};

export default async function AdminSubmissions({ searchParams }: { searchParams: Promise<{ status?: string; genre?: string; package?: string; q?: string }> }) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  let query = supabase
    .from("submissions")
    .select("id, title, status, panel_size, readers_completed, created_at, deadline_at, word_count, genres(name), packages(name), profiles:author_id(display_name, email)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (sp.status) query = query.eq("status", sp.status);
  if (sp.genre) query = query.eq("genre_id", Number(sp.genre));
  if (sp.package) query = query.eq("package_id", Number(sp.package));
  if (sp.q) query = query.ilike("title", `%${sp.q.replace(/[%_]/g, "")}%`);
  const [{ data }, { data: genres }, { data: packages }] = await Promise.all([
    query.returns<Row[]>(),
    supabase.from("genres").select("id, name").order("sort"),
    supabase.from("packages").select("id, name").order("sort"),
  ]);

  return (
    <>
      <PageHeader title="פתיחים" subtitle={`${data?.length ?? 0} תוצאות`} />
      <form className="mb-4 grid gap-2 sm:grid-cols-5">
        <Input name="q" placeholder="חיפוש לפי כותרת" defaultValue={sp.q} aria-label="חיפוש לפי כותרת" />
        <Select name="status" defaultValue={sp.status ?? ""} aria-label="סטטוס">
          <option value="">כל הסטטוסים</option>
          {Object.entries(SUBMISSION_STATUS).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </Select>
        <Select name="genre" defaultValue={sp.genre ?? ""} aria-label="ז׳אנר">
          <option value="">כל הז׳אנרים</option>
          {genres?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </Select>
        <Select name="package" defaultValue={sp.package ?? ""} aria-label="חבילה">
          <option value="">כל החבילות</option>
          {packages?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Button variant="outline">סינון</Button>
      </form>
      <Table>
        <thead>
          <tr>
            <Th>כותרת</Th>
            <Th>כותב/ת</Th>
            <Th>ז׳אנר</Th>
            <Th>סטטוס</Th>
            <Th>פאנל</Th>
            <Th>הוגש</Th>
            <Th>יעד</Th>
          </tr>
        </thead>
        <tbody>
          {data?.map((s) => (
            <tr key={s.id} className="hover:bg-bg">
              <Td>
                <Link href={`/admin/submissions/${s.id}`} className="font-medium text-accent hover:underline">{s.title}</Link>
                <div className="text-xs text-muted">{s.word_count.toLocaleString("he-IL")} מילים</div>
              </Td>
              <Td>{s.profiles?.display_name}<div className="text-xs text-muted" dir="ltr">{s.profiles?.email}</div></Td>
              <Td>{s.genres?.name}</Td>
              <Td><SubmissionStatus status={s.status} /></Td>
              <Td>{s.readers_completed}/{s.panel_size}</Td>
              <Td>{formatDate(s.created_at)}</Td>
              <Td>{formatDate(s.deadline_at)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}
