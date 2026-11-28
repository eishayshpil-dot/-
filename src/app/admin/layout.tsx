import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { AdminNav } from "./admin-nav";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: { default: "ניהול", template: "%s · ניהול פתיח" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireAdmin();
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Logo href="/admin" />
            <span className="rounded-full bg-ink px-2 py-0.5 text-xs text-bg">ניהול</span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-muted">{profile.display_name}</span>
            <Link href="/read" className="text-accent hover:underline">
              לאפליקציה
            </Link>
          </div>
        </div>
        <AdminNav />
      </header>
      <main id="main" className="mx-auto max-w-7xl px-4 py-6">
        {children}
      </main>
    </div>
  );
}
