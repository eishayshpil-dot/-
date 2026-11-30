// Pure report computation from the anonymized payload of get_report_data().

export type ContinueAnswer = "yes" | "maybe" | "no";
export type Reaction = "love" | "confused" | "bored" | "surprised";
export const RATING_KEYS = ["hook", "voice", "clarity", "protagonist", "pace"] as const;
export type RatingKey = (typeof RATING_KEYS)[number];

export const RATING_LABEL: Record<RatingKey, string> = {
  hook: "ההוק",
  voice: "הקול",
  clarity: "הבהירות",
  protagonist: "הדמות הראשית",
  pace: "הקצב",
};

export const REACTIONS: Record<Reaction, { emoji: string; label: string }> = {
  love: { emoji: "❤️", label: "אהבתי" },
  confused: { emoji: "❓", label: "לא הבנתי" },
  bored: { emoji: "😴", label: "משעמם" },
  surprised: { emoji: "⚡", label: "מפתיע" },
};

export type Answers = {
  continue: ContinueAnswer;
  ratings: Record<RatingKey, number>;
  about?: string;
  strongest?: string;
  weakest?: string;
  key_answer?: string;
  note?: string;
  extra?: Record<string, unknown>;
};

export type HighlightInput = {
  paragraph_idx: number;
  start: number;
  end: number;
  quote: string;
  reaction: Reaction;
  note: string | null;
};

export type ReaderInput = {
  response_id: string;
  continue: ContinueAnswer;
  answers: Answers;
  helpful: boolean | null;
  dropoff_idx: number | null;
  max_scroll_pct: number;
  highlights: HighlightInput[];
};

export type ReportInput = {
  submission: {
    id: string;
    title: string;
    genre: string;
    genre_id: number;
    panel_size: number;
    key_question: string | null;
    word_count: number;
    status: string;
    report_ready_at: string | null;
    partial: boolean;
  };
  paragraphs: { idx: number; body: string }[];
  readers: ReaderInput[];
  feedback?: { will_change: "yes" | "maybe" | "no"; comment: string | null } | null;
};

export type ParagraphStat = {
  idx: number;
  body: string;
  dropoffs: number;
  /** readers still engaged after this paragraph (didn't mark a drop-off at or before it) */
  engaged: number;
  engagedPct: number;
  /** 0..1 share of readers who lost interest exactly here */
  heat: number;
  reactions: Record<Reaction, number>;
  highlights: (HighlightInput & { reader: string })[];
};

export type ReaderSummary = {
  label: string;
  response_id: string;
  continue: ContinueAnswer;
  ratings: Record<RatingKey, number>;
  about: string;
  strongest: string;
  weakest: string;
  key_answer: string;
  note: string;
  helpful: boolean | null;
  dropoff_idx: number | null;
};

export type Report = {
  title: string;
  genre: string;
  panelSize: number;
  readerCount: number;
  partial: boolean;
  keyQuestion: string | null;
  continueStats: { yes: number; maybe: number; no: number; yesPct: number; maybePct: number; noPct: number };
  ratings: { key: RatingKey; label: string; avg: number; min: number; max: number }[];
  overallAvg: number;
  paragraphs: ParagraphStat[];
  biggestDropoff: { idx: number; count: number } | null;
  dropoffCount: number;
  avgScrollPct: number;
  readers: ReaderSummary[];
};

const pct = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 100));
const round1 = (n: number) => Math.round(n * 10) / 10;
const clean = (s: unknown) => (typeof s === "string" ? s.trim() : "");

export function readerLabel(i: number): string {
  return `קריאה ${i + 1}`;
}

export function computeReport(input: ReportInput): Report {
  const readers = input.readers;
  const n = readers.length;

  const yes = readers.filter((r) => r.continue === "yes").length;
  const maybe = readers.filter((r) => r.continue === "maybe").length;
  const no = readers.filter((r) => r.continue === "no").length;

  const ratings = RATING_KEYS.map((key) => {
    const vals = readers.map((r) => Number(r.answers.ratings?.[key])).filter((v) => Number.isFinite(v) && v >= 1 && v <= 5);
    const avg = vals.length ? round1(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
    return { key, label: RATING_LABEL[key], avg, min: vals.length ? Math.min(...vals) : 0, max: vals.length ? Math.max(...vals) : 0 };
  });
  const rated = ratings.filter((r) => r.avg > 0);
  const overallAvg = rated.length ? round1(rated.reduce((a, r) => a + r.avg, 0) / rated.length) : 0;

  const labels = new Map(readers.map((r, i) => [r.response_id, readerLabel(i)]));
  const paragraphs: ParagraphStat[] = [...input.paragraphs]
    .sort((a, b) => a.idx - b.idx)
    .map((p) => {
      const dropoffs = readers.filter((r) => r.dropoff_idx === p.idx).length;
      const lostByHere = readers.filter((r) => r.dropoff_idx !== null && r.dropoff_idx <= p.idx).length;
      const reactions: Record<Reaction, number> = { love: 0, confused: 0, bored: 0, surprised: 0 };
      const highlights: ParagraphStat["highlights"] = [];
      for (const r of readers) {
        for (const h of r.highlights) {
          if (h.paragraph_idx !== p.idx) continue;
          reactions[h.reaction] += 1;
          highlights.push({ ...h, reader: labels.get(r.response_id)! });
        }
      }
      highlights.sort((a, b) => a.start - b.start);
      return {
        idx: p.idx,
        body: p.body,
        dropoffs,
        engaged: n - lostByHere,
        engagedPct: pct(n - lostByHere, n),
        heat: n === 0 ? 0 : dropoffs / n,
        reactions,
        highlights,
      };
    });

  const biggest = paragraphs.reduce<{ idx: number; count: number } | null>(
    (best, p) => (p.dropoffs > 0 && (!best || p.dropoffs > best.count) ? { idx: p.idx, count: p.dropoffs } : best),
    null,
  );

  return {
    title: input.submission.title,
    genre: input.submission.genre,
    panelSize: input.submission.panel_size,
    readerCount: n,
    partial: input.submission.partial,
    keyQuestion: input.submission.key_question,
    continueStats: { yes, maybe, no, yesPct: pct(yes, n), maybePct: pct(maybe, n), noPct: pct(no, n) },
    ratings,
    overallAvg,
    paragraphs,
    biggestDropoff: biggest,
    dropoffCount: readers.filter((r) => r.dropoff_idx !== null).length,
    avgScrollPct: n === 0 ? 0 : Math.round(readers.reduce((a, r) => a + (r.max_scroll_pct || 0), 0) / n),
    readers: readers.map((r, i) => ({
      label: readerLabel(i),
      response_id: r.response_id,
      continue: r.continue,
      ratings: r.answers.ratings,
      about: clean(r.answers.about),
      strongest: clean(r.answers.strongest),
      weakest: clean(r.answers.weakest),
      key_answer: clean(r.answers.key_answer),
      note: clean(r.answers.note),
      helpful: r.helpful,
      dropoff_idx: r.dropoff_idx,
    })),
  };
}

/** Splits a paragraph into plain and highlighted segments for rendering. Overlaps are merged. */
export function segmentParagraph(
  body: string,
  ranges: { start: number; end: number; reaction: Reaction }[],
): { text: string; reactions: Reaction[] }[] {
  const points = new Set<number>([0, body.length]);
  for (const r of ranges) {
    points.add(Math.max(0, Math.min(body.length, r.start)));
    points.add(Math.max(0, Math.min(body.length, r.end)));
  }
  const sorted = [...points].sort((a, b) => a - b);
  const out: { text: string; reactions: Reaction[] }[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const [a, b] = [sorted[i], sorted[i + 1]];
    if (a === b) continue;
    const reactions = ranges.filter((r) => r.start <= a && r.end >= b).map((r) => r.reaction);
    const text = body.slice(a, b);
    const last = out[out.length - 1];
    if (last && last.reactions.join() === reactions.join()) last.text += text;
    else out.push({ text, reactions });
  }
  return out;
}
