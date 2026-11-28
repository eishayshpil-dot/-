import Link from "next/link";
import { Coins, Shield } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { BottomNav, ModeSwitch } from "@/components/layout/app-nav";
import { SiteFooter } from "@/components/layout/site-footer";
import { requireMember } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireMember();
  return (
    <div className="pb-20 sm:pb-0">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur no-print">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Logo href="/read" />
          <ModeSwitch />
          <div className="flex items-center gap-2">
            {profile.role === "admin" ? (
              <Link href="/admin" className="inline-flex size-10 items-center justify-center rounded-full text-muted hover:bg-accent-soft hover:text-ink" aria-label="ממשק ניהול">
                <Shield className="size-5" aria-hidden />
              </Link>
            ) : null}
            <Link
              href="/credits"
              className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1.5 text-sm font-semibold text-accent"
              aria-label={`יתרה: ${profile.credit_balance} קרדיטים`}
              data-testid="credit-balance"
            >
              <Coins className="size-4" aria-hidden />
              {profile.credit_balance}
            </Link>
            <Link href="/profile" className="hidden text-sm text-muted hover:text-ink sm:inline">
              {profile.display_name}
            </Link>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-4 py-6">
        {children}
      </main>
      <SiteFooter />
      <BottomNav />
    </div>
  );
}
