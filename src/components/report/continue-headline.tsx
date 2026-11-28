import type { Report } from "@/lib/report";

export function ContinueHeadline({ r }: { r: Report }) {
  const { yes, maybe, no } = r.continueStats;
  const n = r.readerCount || 1;
  const segs = [
    { label: "כן", value: yes, cls: "bg-ok" },
    { label: "אולי", value: maybe, cls: "bg-warn/70" },
    { label: "לא", value: no, cls: "bg-danger/70" },
  ];
  return (
    <section aria-labelledby="continue-h" className="rounded-2xl border border-line bg-paper p-6">
      <h2 id="continue-h" className="text-sm font-medium text-muted">
        מדד ״המשיכו לקרוא״
      </h2>
      <p className="mt-2 font-serif text-5xl font-bold text-ink" data-testid="continue-score">
        {yes} <span className="text-2xl font-normal text-muted">מתוך {r.readerCount}</span>
      </p>
      <p className="mt-1 text-lg">
        {r.readerCount === 0 ? "אף קורא/ת לא הספיק/ה לקרוא עד תאריך היעד." : `${r.continueStats.yesPct}% מהקוראים היו ממשיכים לפרק הבא`}
      </p>
      {r.readerCount > 0 ? (
        <>
          <div className="mt-5 flex h-4 overflow-hidden rounded-full bg-line" role="img" aria-label={`כן: ${yes}, אולי: ${maybe}, לא: ${no}`}>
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
