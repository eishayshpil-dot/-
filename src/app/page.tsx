import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/logo";
import { SiteFooter } from "@/components/layout/site-footer";
import { Ribbon } from "@/components/ribbon";
import { DeskBackdrop, ManuscriptStack, OpenBook, Typewriter } from "@/components/art/illustrations";
import { getSession } from "@/lib/session";

const OPENING = [
  "המפתח עדיין היה מתחת לעציץ הגרניום, כאילו עשרים שנה הן רק הפסקה ארוכה בין שתי שיחות.",
  "בפנים היה ריח של נפטלין ושל משהו מתוק ורקוב, אולי תפוחים ששכחו בקערה. ",
  "היא התחילה מהמטבח, כי מטבח הוא מקום שאפשר לפנות בלי לחשוב.",
  "בצהריים היא ישבה על הרצפה עם כוס תה ובדקה את הקבלות אחת אחת…",
];

const STEPS = [
  { art: ManuscriptStack, title: "מגישים את הפתיח", text: "3,000 עד 5,000 מילים מתחילת הספר, ושאלה אחת שהכי חשוב לכם לדעת." },
  { art: OpenBook, title: "קוראים אמיתיים קוראים", text: "חמישה עד שמונה קוראים שאוהבים את הז׳אנר. כל אחד מניח סימנייה במקום שבו איבד עניין, ומסמן במרקר משפטים שאהב." },
  { art: Typewriter, title: "מקבלים דוח", text: "כמה היו ממשיכים לפרק הבא, איפה עצרו ומה הרגישו. בלי שמות, רק מה שהקוראים חוו." },
];

export default async function Home() {
  const { user } = await getSession();
  const writeHref = user ? "/write/new" : "/login?next=/write/new";
  const readHref = user ? "/read" : "/login?next=/read";
  return (
    <>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <Logo />
        <Button asChild variant={user ? "default" : "outline"} size="sm">
          <Link href={user ? "/read" : "/login"}>{user ? "לאפליקציה" : "כניסה"}</Link>
        </Button>
      </header>

      <main id="main">
        {/* Hero: the product shown, not described — a real opening with a ribbon where readers stopped */}
        <section className="relative overflow-hidden">
          <DeskBackdrop />
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-6 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:pb-24 lg:pt-12">
            <div>
              <h1 className="font-display text-[2.6rem] leading-[1.1] text-ink sm:text-6xl">האם הקוראים היו ממשיכים לדף הבא?</h1>
              <p className="mt-5 max-w-md text-lg leading-relaxed text-muted">
                מעלים את הפתיח של הספר. חמישה קוראים אמיתיים קוראים אותו ומניחים סימנייה בדיוק במקום שבו איבדו עניין.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link href={writeHref}>להגיש פתיח</Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href={readHref}>להצטרף לקוראים</Link>
                </Button>
              </div>
              <p className="mt-4 text-sm text-muted">הפיילוט חינמי. את ההגשה הראשונה אנחנו מכסים, ואת הבאות מרוויחים בקריאה.</p>
            </div>

            <figure className="relative mx-auto w-full max-w-lg" aria-label="דוגמה: דף פתיחה עם סימנייה במקום שבו שני קוראים עצרו">
              <div className="sheet relative px-6 pb-6 pt-8 ps-12 sm:px-9 sm:ps-16">
                <div className="font-serif text-[1.08rem] leading-[1.95] text-ink">
                  {/* the ribbon spans exactly the paragraphs read before the stop */}
                  <div className="relative">
                    <Ribbon height={0} width={18} drop className="absolute -top-10 bottom-1 start-[-2.25rem] !h-auto sm:start-[-2.9rem]" />
                    <p className="mb-3">{OPENING[0]}</p>
                    <p className="mb-2">
                      {OPENING[1]}
                      <mark className="hl-love text-inherit">האור נכנס בפסים דקים שחתכו את הסלון לפרוסות.</mark>
                    </p>
                  </div>
                  <p className="my-3 flex items-center gap-2 font-sans text-sm font-semibold text-ribbon">
                    <span className="h-px flex-1 bg-ribbon/40" aria-hidden />
                    2 מתוך 5 עצרו כאן
                    <span className="h-px w-6 bg-ribbon/40" aria-hidden />
                  </p>
                  <p className="mb-3">{OPENING[2]}</p>
                  <p className="text-muted/70">{OPENING[3]}</p>
                </div>
              </div>
              <figcaption className="mt-4 text-sm text-muted">
                <span className="hl-love px-0.5">משפט במרקר</span> הוא משפט שקורא אהב. הסימנייה האדומה מראה איפה קוראים הניחו את הספר.
              </figcaption>
            </figure>
          </div>
        </section>

        {/* How it works — a real sequence, so it is numbered */}
        <section aria-labelledby="how" className="border-y border-line bg-paper/70">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 id="how" className="font-display text-3xl sm:text-4xl">
              איך זה עובד
            </h2>
            <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
              {STEPS.map(({ art: Art, title, text }, i) => (
                <li key={title} className="flex gap-5 md:flex-col">
                  <div className="w-24 shrink-0 text-accent md:w-36">
                    <Art />
                  </div>
                  <div>
                    <p className="font-display text-xl">
                      <span className="me-2 text-ribbon">{i + 1}.</span>
                      {title}
                    </p>
                    <p className="mt-2 max-w-sm leading-relaxed text-muted">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Readers */}
        <section aria-labelledby="readers" className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2">
          <div>
            <h2 id="readers" className="font-display text-3xl sm:text-4xl">
              אוהבים לקרוא? יש כאן מה לקרוא
            </h2>
            <p className="mt-4 max-w-md text-lg leading-relaxed text-muted">
              פתיחים קצרים מספרים שעוד לא יצאו, מכל הז׳אנרים. כל קריאה ושאלון מזכים בקרדיט, וכשתרצו להגיש פתיח משלכם, הקרדיטים כבר יחכו.
            </p>
            <Button asChild size="lg" variant="outline" className="mt-6">
              <Link href={readHref}>לתור הקריאה</Link>
            </Button>
          </div>
          <dl className="sheet ruled grid grid-cols-3 gap-4 p-8 text-center">
            {[
              ["כ-20", "דקות קריאה לפתיח"],
              ["+1", "קרדיט על כל קריאה"],
              ["48", "שעות שהמקום שמור לכם"],
            ].map(([n, l]) => (
              <div key={l}>
                <dt className="sr-only">{l}</dt>
                <dd className="font-display text-4xl text-accent" dir="ltr">{n}</dd>
                <dd className="mt-1 text-sm leading-snug text-muted">{l}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-16">
          <div className="rounded-[3px] bg-accent px-6 py-10 text-accent-ink sm:px-12">
            <h2 className="font-display text-3xl">הטקסט שלכם נשאר שלכם</h2>
            <p className="mt-3 max-w-2xl leading-relaxed opacity-90">
              כל קורא מאשר התחייבות לסודיות לפני הקריאה. כל מסך מסומן בסימן מים אישי, אי אפשר להעתיק או להדפיס, והאפליקציה לטלפון חוסמת צילומי מסך. הדוח מגיע אליכם בלי שמות של קוראים.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
