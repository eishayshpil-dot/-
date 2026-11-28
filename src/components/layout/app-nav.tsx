"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Coins, PenLine, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/read", label: "קריאה", icon: BookOpen },
  { href: "/write", label: "כתיבה", icon: PenLine },
  { href: "/credits", label: "קרדיטים", icon: Coins },
  { href: "/profile", label: "פרופיל", icon: UserRound },
];

export function ModeSwitch() {
  const path = usePathname();
  const mode = path.startsWith("/write") ? "write" : path.startsWith("/read") ? "read" : null;
  return (
    <nav aria-label="מצב" className="hidden rounded-full border border-line bg-paper p-1 sm:flex">
      {[
        { href: "/write", label: "אני כותב/ת", key: "write" },
        { href: "/read", label: "אני קורא/ת", key: "read" },
      ].map((m) => (
        <Link
          key={m.key}
          href={m.href}
          aria-current={mode === m.key ? "page" : undefined}
          className={cn("rounded-full px-4 py-1.5 text-sm transition-colors", mode === m.key ? "bg-accent text-accent-ink" : "text-muted hover:text-ink")}
        >
          {m.label}
        </Link>
      ))}
    </nav>
  );
}

export function BottomNav() {
  const path = usePathname();
  return (
    <nav aria-label="ניווט ראשי" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden no-print">
      <ul className="grid grid-cols-4">
        {items.map(({ href, label, icon: Icon }) => {
          const active = path === href || path.startsWith(href + "/");
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined} className={cn("flex flex-col items-center gap-0.5 py-2.5 text-xs", active ? "text-accent" : "text-muted")}>
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
