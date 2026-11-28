import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 font-serif text-2xl font-bold text-ink" aria-label="פתיח — לעמוד הבית">
      <span aria-hidden className="grid size-8 place-items-center rounded-lg bg-accent text-base text-accent-ink">פ</span>
      פתיח
    </Link>
  );
}
