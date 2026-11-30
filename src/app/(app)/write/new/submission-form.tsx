"use client";
import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { createSubmission } from "@/app/actions/submissions";
import { Button } from "@/components/ui/button";
import { Alert, Card } from "@/components/ui/card";
import { Field, Hint, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { canAfford, readingsNeeded } from "@/lib/credits";
import { countWordsInParagraphs, paragraphize, readingMinutes, wordLimitState } from "@/lib/text";
import { cn } from "@/lib/utils";

type Pkg = { id: number; name: string; panel_size: number; credit_cost: number };
type Props = {
  genres: { id: number; name: string }[];
  packages: Pkg[];
  balance: number;
  minWords: number;
  maxWords: number;
  readingReward: number;
};

const STEPS = ["פרטים", "הטקסט", "שאלה וחבילה"];
const DRAFT_KEY = "petach.submission.draft";

export function SubmissionForm({ genres, packages, balance, minWords, maxWords, readingReward }: Props) {
  const [state, action] = useActionState(createSubmission, null);
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState("");
  const [blurb, setBlurb] = useState("");
  const [text, setText] = useState("");
  const [pkgId, setPkgId] = useState(packages[0]?.id ?? 0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const loaded = useRef(false);

  // keep a local draft so a writer who runs out of credits doesn't lose the text
  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
      if (d) {
        setTitle(d.title ?? "");
        setGenre(d.genre ?? "");
        setBlurb(d.blurb ?? "");
        setText(d.text ?? "");
      }
    } catch {
      /* storage unavailable */
    }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ title, genre, blurb, text }));
    } catch {
      /* storage unavailable */
    }
  }, [title, genre, blurb, text]);

  const paragraphs = useMemo(() => paragraphize(text), [text]);
  const words = useMemo(() => countWordsInParagraphs(paragraphs), [paragraphs]);
  const limit = wordLimitState(words, minWords, maxWords);
  const pkg = packages.find((p) => p.id === pkgId);
  const afford = canAfford(balance, pkg?.credit_cost ?? 0);

  const stepValid = [title.trim() !== "" && genre !== "" && blurb.length <= 300, limit === "ok", afford.ok];

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    const body = new FormData();
    body.append("file", file);
    try {
      const res = await fetch("/api/docx", { method: "POST", body });
      const json = await res.json();
      if (!res.ok) setUploadError(json.error);
      else setText(json.text);
    } catch {
      setUploadError("ההעלאה נכשלה. אפשר להדביק את הטקסט ידנית.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <form action={action} onSubmit={() => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ } }} className="space-y-6">
      <ol className="flex gap-2" aria-label="שלבי ההגשה">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <button
              type="button"
              onClick={() => (i < step || stepValid.slice(0, i).every(Boolean) ? setStep(i) : null)}
              aria-current={i === step ? "step" : undefined}
              className={cn("w-full border-t-4 pt-2 text-start text-sm", i <= step ? "border-accent text-ink" : "border-line text-muted")}
            >
              <span className="block text-xs">שלב {i + 1}</span>
              {s}
            </button>
          </li>
        ))}
      </ol>

      {/* Step 1 — details (kept mounted so FormData has every field) */}
      <Card className={cn("space-y-5", step !== 0 && "hidden")}>
        <Field label="כותרת" htmlFor="title">
          <Input id="title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="ז׳אנר" htmlFor="genre_id">
            <Select id="genre_id" name="genre_id" value={genre} onChange={(e) => setGenre(e.target.value)} required>
              <option value="">בחירה…</option>
              {genres.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="קהל יעד" htmlFor="audience" hint="לדוגמה: מבוגרים, נוער 14+">
            <Input id="audience" name="audience" maxLength={80} />
          </Field>
        </div>
        <Field label="תקציר קצר" htmlFor="blurb" hint={<span className={cn(blurb.length > 300 && "text-danger")}>{blurb.length}/300 תווים. הקוראים יראו אותו בכרטיס בתור.</span>}>
          <Textarea id="blurb" name="blurb" rows={3} value={blurb} onChange={(e) => setBlurb(e.target.value)} />
        </Field>
        <div className="flex justify-end">
          <Button type="button" onClick={() => setStep(1)} disabled={!stepValid[0]}>
            הלאה לטקסט
          </Button>
        </div>
      </Card>

      {/* Step 2 — text */}
      <Card className={cn("space-y-4", step !== 1 && "hidden")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor="text" className="text-sm font-medium">
            הדביקו את הפתיח או העלו קובץ Word
          </label>
          <div>
            <input ref={fileRef} id="docx" type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" onChange={onFile} />
            <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
              <FileUp aria-hidden /> {uploading ? "ממירים…" : "העלאת ‎.docx"}
            </Button>
          </div>
        </div>
        {uploadError ? <Alert tone="danger">{uploadError}</Alert> : null}
        <Textarea
          id="text"
          name="text"
          rows={14}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="font-serif text-lg leading-loose"
          placeholder="המפתח עדיין היה מתחת לעציץ…"
          aria-describedby="word-count"
        />
        <div id="word-count" aria-live="polite" className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className={cn("font-semibold", limit === "ok" ? "text-ok" : words > 0 ? "text-warn" : "text-muted")}>
            {words.toLocaleString("he-IL")} מילים
            {limit === "too_short" && words > 0 ? `, חסרות עוד ${(minWords - words).toLocaleString("he-IL")}` : ""}
            {limit === "too_long" ? `, ${(words - maxWords).toLocaleString("he-IL")} מעל המקסימום` : ""}
          </span>
          <span className="text-muted">
            {paragraphs.length} פסקאות, כ-{readingMinutes(words)} דקות קריאה. הטווח: {minWords.toLocaleString("he-IL")}–{maxWords.toLocaleString("he-IL")}
          </span>
        </div>
        <Hint>כל שורה חדשה נחשבת לפסקה. כך הקוראים יוכלו לסמן בדיוק איפה איבדו עניין.</Hint>
        <div className="flex justify-between">
          <Button type="button" variant="ghost" onClick={() => setStep(0)}>
            חזרה
          </Button>
          <Button type="button" onClick={() => setStep(2)} disabled={!stepValid[1]}>
            הלאה
          </Button>
        </div>
      </Card>

      {/* Step 3 — question & package */}
      <Card className={cn("space-y-5", step !== 2 && "hidden")}>
        <Field label="השאלה אחת שהכי חשוב לכם לדעת (לא חובה)" htmlFor="key_question" hint="לדוגמה: ״האם הגיבורה אמינה?״ הקוראים יענו עליה בסוף השאלון.">
          <Input id="key_question" name="key_question" maxLength={300} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">גודל הפאנל</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {packages.map((p) => (
              <label key={p.id} className={cn("cursor-pointer rounded-xl border p-4 transition-colors", pkgId === p.id ? "border-accent bg-accent-soft" : "border-line bg-paper")}>
                <input type="radio" name="package_id" value={p.id} checked={pkgId === p.id} onChange={() => setPkgId(p.id)} className="sr-only" />
                <span className="block font-semibold">{p.panel_size} קוראים</span>
                <span className="block text-sm text-muted">{p.credit_cost} קרדיטים, דוח תוך 7 ימים</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="rounded-xl bg-bg p-4 text-sm">
          <div className="flex justify-between">
            <span>היתרה שלך</span>
            <strong>{balance} קרדיטים</strong>
          </div>
          <div className="mt-1 flex justify-between">
            <span>עלות ההגשה</span>
            <strong>{pkg?.credit_cost ?? 0} קרדיטים</strong>
          </div>
        </div>

        {!afford.ok ? (
          <Alert tone="warn" data-testid="missing-credits">
            חסרים לך <strong>{afford.missing}</strong> קרדיטים. כל קריאה ושאלון מזכים ב-{readingReward} קרדיט, כלומר עוד{" "}
            {readingsNeeded(afford.missing, readingReward)} קריאות.{" "}
            <Link href="/read" className="font-semibold text-accent underline">
              לתור הקריאה
            </Link>
            . הטיוטה נשמרת בדפדפן הזה, אז אפשר לחזור ולהגיש אחרי שתצברו קרדיטים.
          </Alert>
        ) : null}

        <label className="flex items-start gap-3 text-sm leading-relaxed">
          <input type="checkbox" name="nda" required className="mt-1 size-5 shrink-0 accent-[var(--accent)]" />
          <span>אישור: הטקסט שלי, ומותר לשלוח אותו לקריאה של {pkg?.panel_size ?? 5} קוראים שהתחייבו לסודיות.</span>
        </label>

        {state && !state.ok ? (
          <Alert tone="danger">
            {state.error}
            {state.code === "INSUFFICIENT_CREDITS" ? (
              <>
                {" "}
                חסרים {state.detail}.{" "}
                <Link href="/read" className="underline">
                  לתור הקריאה
                </Link>
              </>
            ) : null}
          </Alert>
        ) : null}

        <div className="flex justify-between">
          <Button type="button" variant="ghost" onClick={() => setStep(1)}>
            חזרה
          </Button>
          <SubmitButton disabled={!stepValid.every(Boolean)} pendingText="שולחים…">
            הגשה לפאנל
          </SubmitButton>
        </div>
      </Card>
    </form>
  );
}
