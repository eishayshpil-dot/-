"use client";
import { useState } from "react";
import { REACTIONS, segmentParagraph, type Reaction, type Report } from "@/lib/report";
import { cn } from "@/lib/utils";
import { Ribbon } from "@/components/ribbon";

export function DropoffMap({ r }: { r: Report }) {
  const [onlyMarked, setOnlyMarked] = useState(false);
  const marked = (p: Report["paragraphs"][number]) => p.dropoffs > 0 || p.highlights.length > 0;
  const rows = onlyMarked ? r.paragraphs.filter(marked) : r.paragraphs;

  return (
    <section aria-labelledby="map-h" className="sheet p-5 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="map-h" className="font-display text-2xl">
          איפה הניחו את הספר
        </h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyMarked} onChange={(e) => setOnlyMarked(e.target.checked)} className="size-4 accent-[var(--accent)]" />
          להציג רק פסקאות עם סימונים
        </label>
      </div>
      <p className="mt-1 text-sm text-muted">
        {r.dropoffCount === 0
          ? "לא הונחו סימניות: אף קריאה לא נעצרה באמצע. "
          : `${r.dropoffCount} מתוך ${r.readerCount} קוראים סימנו נקודה שבה איבדו עניין${r.biggestDropoff ? `, והכי הרבה בפסקה ${r.biggestDropoff.idx + 1}` : ""}. `}
        עומק גלילה ממוצע: {r.avgScrollPct}%.
      </p>
      <ul className="mt-3 flex flex-wrap gap-3 text-xs text-muted" aria-label="מקרא">
        <li className="flex items-center gap-1.5">
          <Ribbon height={16} width={8} /> סימנייה: כאן נעצרה קריאה. ככל שהיא רחבה וכהה יותר, יותר קוראים עצרו
        </li>
        {(Object.keys(REACTIONS) as Reaction[]).map((k) => (
          <li key={k} className="flex items-center gap-1">
            <span className={cn("rounded px-1", `hl-${k}`)}>{REACTIONS[k].emoji}</span> {REACTIONS[k].label}
          </li>
        ))}
      </ul>

      <ol className="mt-5 space-y-1">
        {rows.map((p) => (
          <li key={p.idx} className="grid grid-cols-[14px_1fr] gap-3 sm:gap-4" data-testid={`para-${p.idx}`}>
            {p.dropoffs > 0 ? (
              <span className="flex justify-center" style={{ opacity: 0.6 + p.heat * 0.4 }}>
                <Ribbon height={0} width={Math.min(14, 6 + p.dropoffs * 3)} className="!h-full min-h-10" />
              </span>
            ) : (
              <span className="mx-auto w-px bg-line" aria-hidden />
            )}
            <div className="py-1.5">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>פסקה {p.idx + 1}</span>
                <span>{p.engagedPct}% עדיין קוראים</span>
                {p.dropoffs > 0 ? (
                  <span className="rounded-full bg-ribbon px-2 py-0.5 font-semibold text-white">
                    {p.dropoffs === 1 ? "קריאה אחת נעצרה כאן" : `${p.dropoffs} קריאות נעצרו כאן`}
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
              <p className="max-w-[65ch] font-serif text-[1.08rem] leading-[1.95] text-ink">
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
