"use client";
import { useState } from "react";
import { REACTIONS, segmentParagraph, type Reaction, type Report } from "@/lib/report";
import { cn } from "@/lib/utils";

export function DropoffMap({ r }: { r: Report }) {
  const [onlyMarked, setOnlyMarked] = useState(false);
  const marked = (p: Report["paragraphs"][number]) => p.dropoffs > 0 || p.highlights.length > 0;
  const rows = onlyMarked ? r.paragraphs.filter(marked) : r.paragraphs;

  return (
    <section aria-labelledby="map-h" className="rounded-2xl border border-line bg-paper p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="map-h" className="text-lg font-semibold">
          מפת הנטישה
        </h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyMarked} onChange={(e) => setOnlyMarked(e.target.checked)} className="size-4 accent-[var(--accent)]" />
          להציג רק פסקאות עם סימונים
        </label>
      </div>
      <p className="mt-1 text-sm text-muted">
        {r.dropoffCount === 0
          ? "אף קורא/ת לא סימן/ה ״כאן איבדתי עניין״. "
          : `${r.dropoffCount} מתוך ${r.readerCount} קוראים סימנו נקודה שבה איבדו עניין${r.biggestDropoff ? `, והכי הרבה בפסקה ${r.biggestDropoff.idx + 1}` : ""}. `}
        עומק גלילה ממוצע: {r.avgScrollPct}%.
      </p>
      <ul className="mt-3 flex flex-wrap gap-3 text-xs text-muted" aria-label="מקרא">
        <li className="flex items-center gap-1.5">
          <span className="h-4 w-1.5 rounded bg-danger" aria-hidden /> פס אדום = כאן איבדו עניין
        </li>
        {(Object.keys(REACTIONS) as Reaction[]).map((k) => (
          <li key={k} className="flex items-center gap-1">
            <span className={cn("rounded px-1", `hl-${k}`)}>{REACTIONS[k].emoji}</span> {REACTIONS[k].label}
          </li>
        ))}
      </ul>

      <ol className="mt-5 space-y-1">
        {rows.map((p) => (
          <li key={p.idx} className="grid grid-cols-[6px_1fr] gap-3" data-testid={`para-${p.idx}`}>
            <span
              className="rounded-full"
              style={{ background: p.heat > 0 ? `color-mix(in srgb, var(--danger) ${Math.round(25 + p.heat * 75)}%, transparent)` : "var(--line)" }}
              aria-hidden
            />
            <div className="py-1.5">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>פסקה {p.idx + 1}</span>
                <span>· {p.engagedPct}% עדיין קוראים</span>
                {p.dropoffs > 0 ? (
                  <span className="rounded-full bg-danger-soft px-2 py-0.5 font-medium text-danger">
                    {p.dropoffs === 1 ? "קורא/ת אחד/ת איבד/ה עניין כאן" : `${p.dropoffs} קוראים איבדו עניין כאן`}
                  </span>
                ) : null}
                {(Object.keys(p.reactions) as Reaction[]).map((k) =>
                  p.reactions[k] ? (
                    <span key={k} className="rounded-full bg-bg px-2 py-0.5" aria-label={`${REACTIONS[k].label}: ${p.reactions[k]}`}>
                      {REACTIONS[k].emoji} {p.reactions[k]}
                    </span>
                  ) : null,
                )}
              </div>
              <p className="font-serif text-[1.05rem] leading-loose text-ink">
                {segmentParagraph(p.body, p.highlights).map((seg, i) =>
                  seg.reactions.length ? (
                    <mark key={i} className={cn("rounded-sm text-inherit", seg.reactions.length > 1 ? "hl-multi" : `hl-${seg.reactions[0]}`)} title={seg.reactions.map((x) => REACTIONS[x].label).join(", ")}>
                      {seg.text}
                    </mark>
                  ) : (
                    <span key={i}>{seg.text}</span>
                  ),
                )}
              </p>
              {p.highlights.filter((h) => h.note).length ? (
                <ul className="mt-1 space-y-0.5 text-sm text-muted">
                  {p.highlights
                    .filter((h) => h.note)
                    .map((h, i) => (
                      <li key={i}>
                        {REACTIONS[h.reaction].emoji} ״{h.note}״ — {h.reader}
                      </li>
                    ))}
                </ul>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
