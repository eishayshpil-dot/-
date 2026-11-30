"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArrowRight, Flag, Minus, Moon, Plus, Sun, X } from "lucide-react";
import { addHighlight, removeHighlight, saveProgress, setDropoff } from "@/app/actions/reading";
import { Button } from "@/components/ui/button";
import { REACTIONS, segmentParagraph, type Reaction } from "@/lib/report";
import { cn } from "@/lib/utils";
import { Watermark } from "./watermark";
import { Ribbon } from "@/components/ribbon";

type Highlight = { id: string; paragraph_idx: number; start_offset: number; end_offset: number; reaction: Reaction; note: string | null };
type Pending = { idx: number; start: number; end: number; quote: string; top: number };

const FONT_SIZES = [16, 18, 20, 22, 25];
const PREFS_KEY = "petach.reader.prefs";

function loadPrefs(): { size: number; night: boolean } {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}");
    return { size: typeof p.size === "number" ? p.size : 2, night: !!p.night };
  } catch {
    return { size: 2, night: false };
  }
}

export function Reader(props: {
  assignmentId: string;
  title: string;
  paragraphs: { idx: number; body: string }[];
  initialDropoff: number | null;
  initialHighlights: Highlight[];
  initialScroll: number;
  readerCode: string;
}) {
  const { assignmentId, paragraphs } = props;
  const [size, setSize] = useState(2);
  const [night, setNight] = useState(false);
  const [dropoff, setDropoffState] = useState<number | null>(props.initialDropoff);
  const [highlights, setHighlights] = useState<Highlight[]>(props.initialHighlights);
  const [pending, setPending] = useState<Pending | null>(null);
  const [note, setNote] = useState("");
  const [activeHl, setActiveHl] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [progress, setProgress] = useState(props.initialScroll);
  const [, startTransition] = useTransition();

  const articleRef = useRef<HTMLDivElement>(null);
  const maxPct = useRef(props.initialScroll);
  const secondsAcc = useRef(0);
  const lastActivity = useRef(Date.now());

  // prefs
  useEffect(() => {
    const p = loadPrefs();
    setSize(p.size);
    setNight(p.night);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ size, night }));
    } catch {
      /* private mode */
    }
  }, [size, night]);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 2600);
  }, []);

  // progress + active reading time
  useEffect(() => {
    const onScroll = () => {
      lastActivity.current = Date.now();
      const el = articleRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const seen = window.innerHeight - rect.top;
      const pct = Math.max(0, Math.min(100, (seen / rect.height) * 100));
      if (pct > maxPct.current) maxPct.current = pct;
      setProgress(maxPct.current);
    };
    const onActivity = () => (lastActivity.current = Date.now());
    const flush = () => {
      if (secondsAcc.current === 0 && maxPct.current === 0) return;
      const secs = secondsAcc.current;
      secondsAcc.current = 0;
      void saveProgress(assignmentId, maxPct.current, secs);
    };
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - lastActivity.current < 60_000) secondsAcc.current += 15;
      flush();
    }, 15_000);
    const onVis = () => document.visibilityState === "hidden" && flush();

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onActivity);
    window.addEventListener("pointerdown", onActivity);
    document.addEventListener("visibilitychange", onVis);
    onScroll();
    return () => {
      window.clearInterval(tick);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("pointerdown", onActivity);
      document.removeEventListener("visibilitychange", onVis);
      flush();
    };
  }, [assignmentId]);

  // confidentiality: block copy / print / save shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ["c", "x", "p", "s", "a"].includes(k)) {
        e.preventDefault();
        if (k !== "a") flash("העתקה, שמירה והדפסה חסומות כדי לשמור על הטקסט של הכותבים.");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flash]);

  const blockCopy = (e: React.SyntheticEvent) => {
    e.preventDefault();
    flash("העתקה חסומה. אפשר להדגיש משפט ולהגיב עליו.");
  };

  // selection → highlight popover (only inside a single paragraph)
  const onSelectEnd = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const pa = (range.startContainer.parentElement ?? null)?.closest<HTMLElement>("[data-pidx]");
    const pb = (range.endContainer.parentElement ?? null)?.closest<HTMLElement>("[data-pidx]");
    if (!pa || pa !== pb) {
      sel.removeAllRanges();
      flash("אפשר להדגיש בתוך פסקה אחת בכל פעם.");
      return;
    }
    const pre = document.createRange();
    pre.selectNodeContents(pa);
    pre.setEnd(range.startContainer, range.startOffset);
    const start = pre.toString().length;
    const quote = range.toString();
    if (quote.trim().length < 2) return;
    const end = start + Math.min(quote.length, 400);
    const rect = range.getBoundingClientRect();
    setActiveHl(null);
    setNote("");
    setPending({ idx: Number(pa.dataset.pidx), start, end, quote: quote.slice(0, 400), top: rect.top + window.scrollY });
  }, [flash]);

  const saveHighlight = (reaction: Reaction) => {
    if (!pending) return;
    const p = pending;
    setPending(null);
    window.getSelection()?.removeAllRanges();
    startTransition(async () => {
      const res = await addHighlight(assignmentId, { paragraph_idx: p.idx, start_offset: p.start, end_offset: p.end, quote: p.quote, reaction, note: note.trim() || undefined });
      if (res.ok && res.data) {
        setHighlights((h) => [...h, { id: res.data!.id, paragraph_idx: p.idx, start_offset: p.start, end_offset: p.end, reaction, note: note.trim() || null }]);
        flash(`${REACTIONS[reaction].emoji} נשמר`);
      } else if (!res.ok) flash(res.error);
    });
  };

  const deleteHighlight = (id: string) => {
    setActiveHl(null);
    startTransition(async () => {
      const res = await removeHighlight(id);
      if (res.ok) setHighlights((h) => h.filter((x) => x.id !== id));
      else flash(res.error);
    });
  };

  // drop-off: the paragraph at ~40% of the viewport height
  const markDropoff = () => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-pidx]"));
    const y = window.innerHeight * 0.4;
    let target = els[0];
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.top <= y) target = el;
      if (r.top <= y && r.bottom >= y) break;
    }
    if (!target) return;
    applyDropoff(Number(target.dataset.pidx));
  };

  const applyDropoff = (idx: number | null) => {
    const prev = dropoff;
    setDropoffState(idx);
    startTransition(async () => {
      const res = await setDropoff(assignmentId, idx);
      if (!res.ok) {
        setDropoffState(prev);
        flash(res.error);
      } else {
        flash(idx === null ? "הסימנייה הוסרה" : prev === null ? `הנחתם סימנייה בפסקה ${idx + 1}` : `הסימנייה עברה לפסקה ${idx + 1}`);
      }
    });
  };

  const byParagraph = useMemo(() => {
    const m = new Map<number, Highlight[]>();
    for (const h of highlights) m.set(h.paragraph_idx, [...(m.get(h.paragraph_idx) ?? []), h]);
    return m;
  }, [highlights]);

  const active = highlights.find((h) => h.id === activeHl);

  return (
    <div className={cn("reader-root min-h-dvh bg-bg text-ink", night && "reader-night")}>
      <Watermark code={props.readerCode} night={night} />

      <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-3 py-2">
          <Link href="/read" className="inline-flex size-10 items-center justify-center rounded-full hover:bg-accent-soft" aria-label="חזרה לתור">
            <ArrowRight className="size-5" aria-hidden />
          </Link>
          <h1 className="min-w-0 flex-1 truncate font-display text-lg">{props.title}</h1>
          <div className="flex items-center gap-1" role="group" aria-label="גודל גופן">
            <Button variant="ghost" size="icon" onClick={() => setSize((s) => Math.max(0, s - 1))} disabled={size === 0} aria-label="הקטנת גופן">
              <Minus aria-hidden />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setSize((s) => Math.min(FONT_SIZES.length - 1, s + 1))} disabled={size === FONT_SIZES.length - 1} aria-label="הגדלת גופן">
              <Plus aria-hidden />
            </Button>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setNight((n) => !n)} aria-pressed={night} aria-label={night ? "מצב יום" : "מצב לילה"}>
            {night ? <Sun aria-hidden /> : <Moon aria-hidden />}
          </Button>
        </div>
        <div className="h-1 bg-line" role="progressbar" aria-label="התקדמות הקריאה" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
          <div className="h-full bg-accent transition-[width]" style={{ width: `${progress}%` }} />
        </div>
      </header>

      <main id="main" className="relative mx-auto max-w-2xl px-5 pb-40 pt-8">
        <p className="mb-8 rounded-lg border-s-4 border-accent bg-accent-soft px-4 py-3 font-sans text-sm leading-relaxed">
          קוראים יקרים, קראו כמו שהייתם קוראים ספר בחנות. כשאתם מרגישים שאיבדתם עניין, לחצו על <strong>״כאן איבדתי עניין״</strong>. אפשר גם לסמן משפט ולהגיב עליו.
        </p>
        <div
          ref={articleRef}
          className="reading-text select-text"
          style={{ fontSize: FONT_SIZES[size] }}
          onCopy={blockCopy}
          onCut={blockCopy}
          onContextMenu={blockCopy}
          onDragStart={(e) => e.preventDefault()}
          onMouseUp={onSelectEnd}
          onTouchEnd={() => window.setTimeout(onSelectEnd, 50)}
          onKeyUp={(e) => e.shiftKey && onSelectEnd()}
          data-testid="reading-text"
        >
          {paragraphs.map((p) => {
            const hls = byParagraph.get(p.idx) ?? [];
            const segs = segmentParagraph(
              p.body,
              hls.map((h) => ({ start: h.start_offset, end: h.end_offset, reaction: h.reaction })),
            );
            const isDrop = dropoff === p.idx;
            return (
              <div key={p.idx} className="relative mb-5">
                {isDrop ? (
                  <>
                    <span className="absolute -top-3 bottom-0 -start-4 sm:-start-7">
                      <Ribbon height={0} width={12} drop className="!h-full" />
                    </span>
                    <div className="mb-2 flex items-center gap-2 font-sans text-sm font-semibold text-ribbon" data-testid="dropoff-marker">
                      כאן הנחתי את הספר
                      <button type="button" onClick={() => applyDropoff(null)} className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-normal underline" aria-label="הסרת הסימנייה">
                        <X className="size-3" aria-hidden /> להסיר
                      </button>
                    </div>
                  </>
                ) : null}
                <p data-pidx={p.idx}>
                  {segs.map((s, i) => {
                    if (!s.reactions.length) return <span key={i}>{s.text}</span>;
                    // find the highlight covering this segment to make it tappable
                    const segStart = segs.slice(0, i).reduce((a, x) => a + x.text.length, 0);
                    const h = hls.find((x) => x.start_offset <= segStart && x.end_offset >= segStart + s.text.length);
                    return (
                      <mark
                        key={i}
                        className={cn("cursor-pointer rounded-sm text-inherit", s.reactions.length > 1 ? "hl-multi" : `hl-${s.reactions[0]}`)}
                        onClick={() => h && setActiveHl(h.id)}
                        title={s.reactions.map((r) => REACTIONS[r].label).join(", ")}
                      >
                        {s.text}
                      </mark>
                    );
                  })}
                </p>
              </div>
            );
          })}
        </div>

        <div className="sheet ruled mt-12 p-6 text-center font-sans">
          <p className="font-display text-2xl">סוף הפתיח</p>
          <p className="mt-1 text-sm text-muted">עוד כמה שאלות קצרות, וזהו. התשובות שלכם הן מה שיגיע לכותבים.</p>
          <Button asChild size="lg" className="mt-4">
            <Link href={`/read/${assignmentId}/questionnaire`} onClick={() => void saveProgress(assignmentId, Math.max(maxPct.current, 100), secondsAcc.current)}>
              לשאלון
            </Link>
          </Button>
        </div>
      </main>

      {/* Highlight popover */}
      {pending ? (
        <div className="absolute inset-x-0 z-40 px-4" style={{ top: Math.max(pending.top - 150, 70) }} role="dialog" aria-label="תגובה למשפט">
          <div className="mx-auto max-w-sm rounded-2xl border border-line bg-paper p-3 font-sans shadow-lg">
            <div className="flex justify-between gap-1">
              {(Object.keys(REACTIONS) as Reaction[]).map((r) => (
                <button key={r} type="button" onClick={() => saveHighlight(r)} className="flex flex-1 flex-col items-center rounded-xl py-2 text-xs hover:bg-accent-soft">
                  <span className="text-xl" aria-hidden>
                    {REACTIONS[r].emoji}
                  </span>
                  {REACTIONS[r].label}
                </button>
              ))}
            </div>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} placeholder="הערה קצרה (לא חובה)" className="mt-2 h-9 w-full rounded-lg border border-line bg-bg px-2 text-sm" aria-label="הערה להדגשה" />
            <button type="button" className="mt-2 w-full text-xs text-muted underline" onClick={() => { setPending(null); window.getSelection()?.removeAllRanges(); }}>
              ביטול
            </button>
          </div>
        </div>
      ) : null}

      {active ? (
        <div className="fixed inset-x-0 bottom-24 z-40 px-4" role="dialog" aria-label="הדגשה">
          <div className="mx-auto flex max-w-sm items-center justify-between gap-3 rounded-2xl border border-line bg-paper p-3 text-sm shadow-lg">
            <span>
              {REACTIONS[active.reaction].emoji} {REACTIONS[active.reaction].label}
              {active.note ? `: ${active.note}` : ""}
            </span>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => deleteHighlight(active.id)}>
                הסרה
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setActiveHl(null)} aria-label="סגירה">
                <X aria-hidden />
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Drop-off bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3 font-sans">
          <Button onClick={markDropoff} className="flex-1 bg-ribbon text-white hover:brightness-110" data-testid="dropoff-button">
            <Flag aria-hidden /> {dropoff === null ? "כאן איבדתי עניין" : "להעביר את הסימנייה לכאן"}
          </Button>
          {progress >= 90 ? (
            <Button asChild>
              <Link href={`/read/${assignmentId}/questionnaire`}>לשאלון</Link>
            </Button>
          ) : null}
        </div>
      </div>

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4 font-sans">
        {toast ? <div className="rounded-full bg-ink px-4 py-2 text-sm text-bg shadow-lg">{toast}</div> : null}
      </div>
    </div>
  );
}
