import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireMember } from "@/lib/session";

export const metadata = { title: "תודה!" };

export default async function DonePage({ searchParams }: { searchParams: Promise<{ credits?: string }> }) {
  const { profile } = await requireMember();
  const { credits } = await searchParams;
  const n = Number(credits ?? 0);
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10 text-center">
      <Card className="p-8">
        <p className="text-5xl" aria-hidden>
          📖
        </p>
        <h1 className="mt-4 font-serif text-3xl font-bold">תודה על הקריאה!</h1>
        {n > 0 ? (
          <p className="mt-3 text-lg" data-testid="credits-awarded">
            קיבלת <strong>+{n}</strong> {n === 1 ? "קרדיט" : "קרדיטים"}. היתרה שלך: <strong>{profile.credit_balance}</strong>.
          </p>
        ) : (
          <p className="mt-3 text-muted">התגובה שלך נשמרה.</p>
        )}
        <p className="mt-2 text-sm text-muted">אם הכותב/ת ידרג/תדרג את התגובה שלך כמועילה, יחכה לך בונוס.</p>
        <div className="mt-6 flex flex-col gap-2">
          <Button asChild size="lg">
            <Link href="/read">לפתיח הבא</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/write/new">להגיש פתיח משלי</Link>
          </Button>
        </div>
      </Card>
    </main>
  );
}
