// Original line illustrations from the writer's desk. Drawn in currentColor (bookcloth by default),
// with the two brand accents used sparingly: marker yellow and ribbon red. All decorative (aria-hidden).
import { cn } from "@/lib/utils";

type ArtProps = { className?: string };
const base = { fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export function FountainPen({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 220 220" className={cn("h-auto w-full", className)} aria-hidden {...base}>
      <path d="M44 176c22-6 30-26 52-24s16 22 40 18 30-30 52-26" strokeWidth={2} strokeDasharray="1 0" opacity=".45" />
      <g transform="rotate(-40 120 100)">
        <rect x="104" y="20" width="32" height="96" rx="10" />
        <path d="M104 46h32M104 98h32" />
        <rect x="134" y="28" width="6" height="40" rx="3" fill="currentColor" opacity=".25" />
        <path d="M108 116l12 42 12-42" />
        <path d="M120 128v22" />
        <circle cx="120" cy="128" r="3.2" fill="currentColor" />
      </g>
      <circle cx="60" cy="172" r="5" fill="var(--ink)" stroke="none" opacity=".75" />
      <circle cx="74" cy="182" r="2.6" fill="var(--ink)" stroke="none" opacity=".5" />
    </svg>
  );
}

export function ManuscriptStack({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 240 220" className={cn("h-auto w-full", className)} aria-hidden {...base}>
      <rect x="50" y="34" width="140" height="170" rx="3" transform="rotate(-6 120 120)" opacity=".35" />
      <rect x="46" y="28" width="140" height="170" rx="3" transform="rotate(3 120 120)" opacity=".6" />
      <rect x="48" y="22" width="140" height="172" rx="3" fill="var(--paper)" />
      {[48, 62, 76, 90, 104, 118, 132, 146, 160].map((y, i) => (
        <path key={y} d={`M64 ${y}h${i % 3 === 2 ? 70 : 104}`} strokeWidth={2} opacity=".55" />
      ))}
      <path d="M64 90h62" stroke="var(--marker)" strokeWidth={9} opacity=".9" />
      <path d="M64 90h62" strokeWidth={2} opacity=".55" />
      <path d="M196 70c10 2 16 10 12 18s-14 6-14 14" strokeWidth={1.8} opacity=".6" />
      <path d="M62 22v68l7-6 7 6V22" fill="var(--ribbon)" stroke="none" />
    </svg>
  );
}

export function CoffeeRing({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 200 200" className={cn("h-auto w-full", className)} aria-hidden fill="none" stroke="currentColor" strokeLinecap="round">
      <path d="M100 26c42 0 74 30 74 72s-32 76-74 76-74-32-74-76 34-72 74-72z" strokeWidth={7} opacity=".14" />
      <path d="M100 34c36 0 64 28 64 64" strokeWidth={3} opacity=".18" />
      <path d="M60 160c12 8 26 12 40 12" strokeWidth={4} opacity=".16" />
    </svg>
  );
}

export function Typewriter({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 240 200" className={cn("h-auto w-full", className)} aria-hidden {...base}>
      <rect x="78" y="18" width="84" height="62" rx="2" fill="var(--paper)" />
      <path d="M90 36h56M90 48h48M90 60h30" strokeWidth={2} opacity=".55" />
      <path d="M40 82h160" />
      <rect x="30" y="78" width="180" height="20" rx="8" />
      <path d="M44 98l-12 58c-1 6 3 10 9 10h158c6 0 10-4 9-10l-12-58" />
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3, 4, 5, 6, 7].map((c) => <circle key={`${r}${c}`} cx={66 + c * 16 - (r % 2) * 8} cy={118 + r * 14} r={4} strokeWidth={2} />),
      )}
      <path d="M90 160h60" strokeWidth={6} />
      <circle cx="22" cy="88" r="6" />
      <circle cx="218" cy="88" r="6" />
    </svg>
  );
}

export function OpenBook({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 240 180" className={cn("h-auto w-full", className)} aria-hidden {...base}>
      <path d="M120 40c-26-16-64-18-96-8v118c32-10 70-8 96 8 26-16 64-18 96-8V32c-32-10-70-8-96 8z" fill="var(--paper)" />
      <path d="M120 40v118" />
      {[60, 74, 88, 102, 116].map((y) => (
        <g key={y} strokeWidth={2} opacity=".5">
          <path d={`M40 ${y}c20-4 42-3 62 2`} />
          <path d={`M138 ${y + 3}c20-5 42-6 62-2`} />
        </g>
      ))}
      <path d="M150 34v84l8-7 8 7V30" fill="var(--ribbon)" stroke="none" />
    </svg>
  );
}

/** Faint desk still-life used behind heroes and welcome screens. */
export function DeskBackdrop({ className }: ArtProps) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <CoffeeRing className="absolute -end-16 -top-10 w-64 text-accent sm:w-80" />
      <FountainPen className="absolute -start-4 bottom-2 w-36 rotate-6 text-accent/25 sm:w-52 lg:hidden" />
    </div>
  );
}
