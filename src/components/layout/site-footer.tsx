import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line py-8 text-sm text-muted no-print">
      <div className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-2 px-4">
        <span>© פתיח {new Date().getFullYear()}</span>
        <Link href="/terms" className="hover:text-ink">תקנון</Link>
        <Link href="/privacy" className="hover:text-ink">מדיניות פרטיות</Link>
        <Link href="/accessibility" className="hover:text-ink">הצהרת נגישות</Link>
        <Link href="/report-issue" className="hover:text-ink">דיווח על דליפה או הפרה</Link>
      </div>
    </footer>
  );
}
