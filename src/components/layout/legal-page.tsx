import { Logo } from "./logo";
import { SiteFooter } from "./site-footer";
import { Alert } from "@/components/ui/card";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <header className="mx-auto max-w-3xl px-4 py-5">
        <Logo />
      </header>
      <main id="main" className="mx-auto max-w-3xl px-4">
        <h1 className="font-serif text-3xl font-bold">{title}</h1>
        <Alert tone="warn" className="mt-4">
          טיוטה לבדיקת עורך/ת דין. הטקסט הזה אינו מסמך משפטי סופי.
        </Alert>
        <div className="prose-legal mt-6 space-y-4 leading-relaxed [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ms-5 [&_li]:list-disc">{children}</div>
      </main>
      <SiteFooter />
    </>
  );
}
