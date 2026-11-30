import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/logo";
import { Alert, Card } from "@/components/ui/card";
import { headers } from "next/headers";
import { getSession } from "@/lib/session";
import { LoginForms } from "./login-forms";

export const metadata = { title: "כניסה" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; invite?: string }> }) {
  const { next: rawNext = "/read", error, invite } = await searchParams;
  const next = invite ? `/onboarding?invite=${encodeURIComponent(invite)}` : rawNext;
  const { user } = await getSession();
  if (user) redirect(next.startsWith("/") ? next : "/read");
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-8 text-center">
        <Logo />
        <p className="mt-3 text-muted">כניסה או הרשמה. אין צורך בסיסמה.</p>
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
    </main>
  );
}
