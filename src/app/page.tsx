import Link from "next/link";
import { BookOpen, LineChart, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/logo";
import { SiteFooter } from "@/components/layout/site-footer";
import { getSession } from "@/lib/session";

export default async function Home() {
  const { user } = await getSession();
  return (
    <>
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5">
        <Logo />
        <Button asChild variant={user ? "default" : "outline"} size="sm">
          <Link href={user ? "/read" : "/login"}>{user ? "לאפליקציה" : "כניסה"}</Link>
        </Button>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-4">
        <section className="py-12 sm:py-20">
          <p className="mb-3 text-sm font-medium text-accent">פאנל קוראים לפתיחי ספרים</p>
          <h1 className="max-w-2xl font-serif text-4xl font-bold leading-tight text-ink sm:text-5xl">
            האם הקוראים שלך היו ממשיכים לפרק הבא?
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
            מעלים את הפתיח, 3,000–5,000 מילים. קבוצה של 5 עד 8 קוראים אמיתיים קוראת אותו, ואתם מקבלים דוח: כמה היו ממשיכים, איפה איבדו עניין ומה הרגישו.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href={user ? "/write/new" : "/login?next=/write/new"}>להגיש פתיח</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={user ? "/read" : "/login?next=/read"}>להצטרף כקוראים</Link>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted">הפיילוט חינמי. ההגשה הראשונה עלינו, ואת ההגשות הבאות מרוויחים בקריאה.</p>
        </section>

        <section aria-labelledby="how" className="grid gap-4 pb-8 sm:grid-cols-3">
          <h2 id="how" className="sr-only">איך זה עובד</h2>
          {[
            { icon: BookOpen, title: "קוראים אמיתיים", text: "לא עורך ולא בינה מלאכותית. קבוצה של קוראים שאוהבים את הז׳אנר שלכם." },
            { icon: LineChart, title: "דוח מבוסס נתונים", text: "מדד ״המשיכו לקרוא״, מפת חום של המקומות שבהם איבדו עניין, ציונים וציטוטים." },
            { icon: Users, title: "קוראים כדי שיקראו אתכם", text: "כל קריאה ושאלון מזכים בקרדיט. כך כל כותב/ת הוא/היא גם חלק מהפאנל." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-line bg-paper p-5">
              <Icon className="mb-3 size-6 text-accent" aria-hidden />
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
