import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireMember } from "@/lib/session";
import { OpenBook } from "@/components/art/illustrations";

export const metadata = { title: "תודה!" };

export default async function DonePage({ searchParams }: { searchParams: Promise<{ credits?: string }> }) {
  const { profile } = await requireMember();
  const { credits } = await searchParams;
  const n = Number(credits ?? 0);
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10 text-center">
      <Card className="ruled p-8">
        <div className="mx-auto w-40 text-accent">
          <OpenBook />
        </div>
        <h1 className="mt-4 font-display text-3xl">תודה על הקריאה!</h1>
        {n > 0 ? (
          <p className="mt-3 text-lg" data-testid="credits-awarded">
            נוסף לכם <strong dir="ltr">+{n}</strong> {n === 1 ? "קרדיט" : "קרדיטים"}. היתרה עכשיו: <strong>{profile.credit_balance}</strong>.
          </p>
        ) : (
          <p className="mt-3 text-muted">התגובה שלכם נשמרה.</p>
        )}
        <p className="mt-2 text-sm text-muted">אם הכותבים ידרגו את התגובה שלכם כמועילה, יחכה לכם בונוס.</p>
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
