"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const items = [
  { href: "/admin", label: "דשבורד" },
  { href: "/admin/submissions", label: "פתיחים" },
  { href: "/admin/pilot", label: "בריאות הפיילוט" },
  { href: "/admin/users", label: "משתמשים" },
  { href: "/admin/quality", label: "בקרת איכות" },
  { href: "/admin/flags", label: "דיווחים" },
  { href: "/admin/invites", label: "קודי הזמנה" },
  { href: "/admin/settings", label: "הגדרות" },
  { href: "/admin/audit", label: "יומן פעולות" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="ניווט ניהול" className="mx-auto max-w-7xl overflow-x-auto px-4">
      <ul className="flex gap-1">
        {items.map((i) => {
          const active = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={cn("block whitespace-nowrap border-b-2 px-3 py-2.5 text-sm", active ? "border-accent font-semibold text-ink" : "border-transparent text-muted hover:text-ink")}
              >
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
