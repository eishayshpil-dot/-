import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-end gap-2 font-display text-2xl leading-none text-ink" aria-label="פתיח, לעמוד הבית">
      <span aria-hidden className="relative inline-block h-8 w-6 rounded-[2px] bg-accent">
        <span className="ribbon-shape absolute start-1 top-0 block h-9 w-2 bg-ribbon" />
      </span>
      פתיח
    </Link>
  );
}
