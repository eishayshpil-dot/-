import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata = { title: "חזרה לאפליקציה", robots: { index: false } };

/** Shown in the phone's browser when an email login link was requested from the Android app. */
export default async function OpenAppPage({ searchParams }: { searchParams: Promise<{ code?: string; next?: string }> }) {
  const { code = "", next = "/read" } = await searchParams;
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/read";
  const appLink = `petach://auth?code=${encodeURIComponent(code)}&next=${encodeURIComponent(safeNext)}`;
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10 text-center">
      <div className="mb-6">
        <Logo />
      </div>
      <Card className="space-y-4 p-6">
        <h1 className="font-serif text-2xl font-bold">כמעט בפנים</h1>
        <p className="leading-relaxed text-muted">ביקשת להיכנס מהאפליקציה של פתיח, והקישור נפתח בדפדפן. לוחצים כאן כדי לחזור לאפליקציה ולהשלים את הכניסה:</p>
        <Button asChild size="lg" className="w-full">
          <a href={appLink} data-testid="open-app">
            חזרה לאפליקציה
          </a>
        </Button>
        <p className="text-sm text-muted">
          לא משתמשים באפליקציה?{" "}
          <Link href={`/login?next=${encodeURIComponent(safeNext)}`} className="text-accent underline">
            לבקש קישור חדש כאן בדפדפן
          </Link>
        </p>
      </Card>
    </main>
  );
}
