import Link from "next/link";
import { Card, PageHeader } from "@/components/ui/card";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata = { title: "בריאות הפיילוט" };

type Health = {
  targets: { fill_days: number; change_pct: number; resubmit_pct: number; flag_pct: number };
  median_fill_days: number | null; full_panel_pct: number | null; change_pct: number | null; resubmit_pct: number | null; flag_pct: number | null;
  feedback: { yes: number; maybe: number; no: number };
  writers: number; readers_active_14d: number; open_slots: number;
  credits_in_circulation: number; credits_earned_30d: number; credits_spent_30d: number;
  stalled: { id: string; title: string; days: number; completed: number; panel: number }[];
  hoarders: { id: string; name: string; balance: number }[];
  takers: { id: string; name: string; submissions: number; readings: number }[];
};

type Verdict = "ok" | "bad" | "none";

function KPI({ label, value, target, verdict, unit = "" }: { label: string; value: number | null; target: string; verdict: Verdict; unit?: string }) {
  const tone = { ok: "border-ok/40 bg-ok-soft", bad: "border-danger/40 bg-danger-soft", none: "" }[verdict];
  return (
    <Card className={cn("p-4", tone)}>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-3xl font-bold">{value === null ? "—" : `${value}${unit}`}</p>
      <p className="mt-1 text-xs">
        יעד: {target} · {verdict === "none" ? "אין עדיין נתונים" : verdict === "ok" ? "✓ עומד ביעד" : "✗ מתחת ליעד"}
      </p>
    </Card>
  );
}

export default async function PilotHealth() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.rpc("admin_pilot_health");
  const h = data as Health;
  const v = (val: number | null, ok: (x: number) => boolean): Verdict => (val === null ? "none" : ok(val) ? "ok" : "bad");
  const fb = h.feedback.yes + h.feedback.maybe + h.feedback.no;
  const ratio = h.credits_spent_30d === 0 ? null : Math.round((h.credits_earned_30d / h.credits_spent_30d) * 10) / 10;

  return (
    <>
      <PageHeader title="בריאות הפיילוט" subtitle="ארבעה מדדים שקובעים אם ממשיכים לשלב התשלום. את היעדים אפשר לשנות בעמוד ההגדרות." />
      <section aria-labelledby="kpi-h">
        <h2 id="kpi-h" className="sr-only">מדדי הצלחה</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KPI label="חציון ימים עד דוח" value={h.median_fill_days} target={`עד ${h.targets.fill_days}`} verdict={v(h.median_fill_days, (x) => x <= h.targets.fill_days)} />
          <KPI label="כותבים שישנו את הפתיח" value={h.change_pct} unit="%" target={`${h.targets.change_pct}%+`} verdict={v(h.change_pct, (x) => x >= h.targets.change_pct)} />
          <KPI label="כותבים שהגישו שוב" value={h.resubmit_pct} unit="%" target={`${h.targets.resubmit_pct}%+`} verdict={v(h.resubmit_pct, (x) => x >= h.targets.resubmit_pct)} />
          <KPI label="ביקורות שסומנו כחשודות" value={h.flag_pct} unit="%" target={`עד ${h.targets.flag_pct}%`} verdict={v(h.flag_pct, (x) => x <= h.targets.flag_pct)} />
        </div>
        <p className="mt-2 text-xs text-muted">
          משוב על דוחות: {fb} תשובות (כן {h.feedback.yes} · אולי {h.feedback.maybe} · לא {h.feedback.no}) · פאנלים שהתמלאו במלואם: {h.full_panel_pct ?? "—"}%
        </p>
      </section>

      <section className="mt-8" aria-labelledby="econ-h">
        <h2 id="econ-h" className="mb-3 font-semibold">כלכלת הקרדיטים</h2>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            ["כותבים", h.writers],
            ["קוראים פעילים (14 יום)", h.readers_active_14d],
            ["מקומות פנויים בפאנלים", h.open_slots],
            ["קרדיטים במחזור", h.credits_in_circulation],
            ["נצברו / נוצלו (30 יום)", `${h.credits_earned_30d} / ${h.credits_spent_30d}${ratio !== null ? ` (×${ratio})` : ""}`],
          ].map(([l, val]) => (
            <Card key={String(l)} className="p-4">
              <dt className="text-xs text-muted">{l}</dt>
              <dd className="mt-1 text-2xl font-bold">{val}</dd>
            </Card>
          ))}
        </dl>
        <p className="mt-2 text-xs text-muted">
          כשנוצלו יותר קרדיטים משנצברו, אין מספיק קריאה ביחס להגשות, והפאנלים יתעכבו. כדאי לגייס קוראי בית או לתת להם בונוס דרך קודי הזמנה.
        </p>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <Card>
          <h2 className="font-semibold">פאנלים תקועים</h2>
          <p className="text-xs text-muted">יותר מ-72 שעות אחרי אישור, ופחות מחצי מהקוראים סיימו</p>
          <ul className="mt-3 space-y-2 text-sm">
            {h.stalled.map((s) => (
              <li key={s.id} className="flex justify-between gap-2">
                <Link href={`/admin/submissions/${s.id}`} className="text-accent hover:underline">{s.title}</Link>
                <span className="text-muted">{s.completed}/{s.panel} · {s.days} ימים</span>
              </li>
            ))}
            {!h.stalled.length ? <li className="text-muted">אין. 👍</li> : null}
          </ul>
        </Card>
        <Card>
          <h2 className="font-semibold">צוברים בלי להגיש</h2>
          <p className="text-xs text-muted">10 קרדיטים ומעלה, בלי הגשה ב-30 הימים האחרונים</p>
          <ul className="mt-3 space-y-2 text-sm">
            {h.hoarders.map((p) => (
              <li key={p.id} className="flex justify-between"><Link href={`/admin/users/${p.id}`} className="text-accent hover:underline">{p.name}</Link><span>{p.balance}</span></li>
            ))}
            {!h.hoarders.length ? <li className="text-muted">אין.</li> : null}
          </ul>
        </Card>
        <Card>
          <h2 className="font-semibold">מגישים בלי לקרוא</h2>
          <p className="text-xs text-muted">הגישו לפחות פעם אחת ולא השלימו אף קריאה</p>
          <ul className="mt-3 space-y-2 text-sm">
            {h.takers.map((p) => (
              <li key={p.id} className="flex justify-between"><Link href={`/admin/users/${p.id}`} className="text-accent hover:underline">{p.name}</Link><span>{p.submissions} הגשות</span></li>
            ))}
            {!h.takers.length ? <li className="text-muted">אין.</li> : null}
          </ul>
        </Card>
      </div>
    </>
  );
}
