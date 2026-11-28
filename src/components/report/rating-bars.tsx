import type { Report } from "@/lib/report";

export function RatingBars({ r }: { r: Report }) {
  return (
    <section aria-labelledby="ratings-h" className="rounded-2xl border border-line bg-paper p-6">
      <div className="flex items-baseline justify-between">
        <h2 id="ratings-h" className="text-lg font-semibold">
          הציונים
        </h2>
        <span className="text-sm text-muted">ממוצע כללי {r.overallAvg || "—"} / 5</span>
      </div>
      <dl className="mt-4 space-y-3">
        {r.ratings.map((x) => (
          <div key={x.key}>
            <div className="mb-1 flex justify-between text-sm">
              <dt>{x.label}</dt>
              <dd>
                <strong>{x.avg || "—"}</strong>
                {x.avg ? <span className="text-muted"> (טווח {x.min}–{x.max})</span> : null}
              </dd>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-line" aria-hidden>
              <div className="h-full rounded-full bg-accent" style={{ width: `${(x.avg / 5) * 100}%` }} />
            </div>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-muted">השוואה לממוצע הז׳אנר תתווסף כשיצטברו מספיק נתונים.</p>
    </section>
  );
}
