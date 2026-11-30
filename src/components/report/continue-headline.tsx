import type { Report } from "@/lib/report";

export function ContinueHeadline({ r }: { r: Report }) {
  const { yes, maybe, no } = r.continueStats;
  const n = r.readerCount || 1;
  const segs = [
    { label: "כן", value: yes, cls: "bg-accent" },
    { label: "אולי", value: maybe, cls: "bg-marker" },
    { label: "לא", value: no, cls: "bg-ribbon" },
  ];
  return (
    <section aria-labelledby="continue-h" className="sheet p-6 sm:p-8">
      <h2 id="continue-h" className="font-display text-xl text-muted">
        היו ממשיכים לפרק הבא
      </h2>
      <p className="mt-2 font-display text-6xl leading-none text-accent" data-testid="continue-score">
        {yes} <span className="text-3xl text-ink">מתוך {r.readerCount}</span>
      </p>
      <p className="mt-3 text-lg">
        {r.readerCount === 0 ? "עד תאריך היעד לא הושלמו קריאות." : `כלומר ${r.continueStats.yesPct}% מהקוראים`}
      </p>
      {r.readerCount > 0 ? (
        <>
          <div className="mt-6 flex h-3 overflow-hidden rounded-full bg-line" role="img" aria-label={`כן: ${yes}, אולי: ${maybe}, לא: ${no}`}>
            {segs.map((s) => (s.value ? <div key={s.label} className={s.cls} style={{ width: `${(s.value / n) * 100}%` }} /> : null))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {segs.map((s) => (
              <li key={s.label} className="flex items-center gap-2">
                <span className={`size-3 rounded-full ${s.cls}`} aria-hidden />
                {s.label}: <strong>{s.value}</strong>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
