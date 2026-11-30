import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/logo";
import { Alert, Card } from "@/components/ui/card";
import { headers } from "next/headers";
import { getSession } from "@/lib/session";
import { LoginForms } from "./login-forms";
import { DeskBackdrop, ManuscriptStack } from "@/components/art/illustrations";

export const metadata = { title: "כניסה" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; invite?: string }> }) {
  const { next: rawNext = "/read", error, invite } = await searchParams;
  const next = invite ? `/onboarding?invite=${encodeURIComponent(invite)}` : rawNext;
  const { user } = await getSession();
  if (user) redirect(next.startsWith("/") ? next : "/read");
  return (
    <main id="main" className="relative flex min-h-dvh flex-col justify-center overflow-hidden px-4 py-10">
      <DeskBackdrop />
      <div className="relative mx-auto w-full max-w-md">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-4 w-28 text-accent">
          <ManuscriptStack />
        </div>
        <Logo />
        <h1 className="mt-4 font-display text-3xl">ברוכים הבאים</h1>
        <p className="mt-2 text-muted">כניסה או הרשמה, בלי סיסמה. נשלח לכם קישור למייל.</p>
      </div>
      <Card className="p-6">
        {error ? (
          <Alert tone="danger" className="mb-4">
            {error === "link" ? "הקישור פג או כבר נוצל. אפשר לבקש קישור חדש." : "ההתחברות לא הצליחה. כדאי לנסות שוב."}
          </Alert>
        ) : null}
        <LoginForms next={next} devLogin={process.env.NEXT_PUBLIC_DEV_PASSWORD_LOGIN === "true"} inApp={(await headers()).get("user-agent")?.includes("PetachAndroid") ?? false} />
      </Card>
      <p className="mt-6 text-center text-xs leading-relaxed text-muted">
        בהמשך ההרשמה נבקש לאשר את התקנון ואת התחייבות הסודיות. הפיילוט פתוח לקוראים מגיל 18.
      </p>
      </div>
    </main>
  );
}
