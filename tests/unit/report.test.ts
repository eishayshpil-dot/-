import { describe, expect, it } from "vitest";
import { computeReport, segmentParagraph, type ReaderInput, type ReportInput } from "@/lib/report";

const reader = (id: string, cont: ReaderInput["continue"], r: number[], dropoff: number | null, extra: Partial<ReaderInput> = {}): ReaderInput => ({
  response_id: id,
  continue: cont,
  answers: {
    continue: cont,
    ratings: { hook: r[0], voice: r[1], clarity: r[2], protagonist: r[3], pace: r[4] },
    about: ` על ${id} `,
    note: "הערה",
  },
  helpful: null,
  dropoff_idx: dropoff,
  max_scroll_pct: 100,
  highlights: [],
  ...extra,
});

const base = (readers: ReaderInput[]): ReportInput => ({
  submission: { id: "s", title: "כותרת", genre: "מתח", genre_id: 2, panel_size: 5, key_question: null, word_count: 4000, status: "report_ready", report_ready_at: null, partial: false },
  paragraphs: [0, 1, 2, 3].map((idx) => ({ idx, body: `פסקה ${idx}` })),
  readers,
});

describe("computeReport", () => {
  const input = base([
    reader("a", "yes", [5, 4, 4, 4, 4], null),
    reader("b", "yes", [4, 5, 4, 3, 3], null, {
      highlights: [{ paragraph_idx: 3, start: 0, end: 4, quote: "פסקה", reaction: "love", note: null }],
    }),
    reader("c", "maybe", [3, 4, 3, 3, 2], 1),
    reader("d", "no", [2, 4, 4, 2, 2], 1, { max_scroll_pct: 50 }),
    reader("e", "yes", [4, 5, 5, 4, 4], 2),
  ]);
  const rep = computeReport(input);

  it("computes the continue-reading headline", () => {
    expect(rep.readerCount).toBe(5);
    expect(rep.continueStats).toEqual({ yes: 3, maybe: 1, no: 1, yesPct: 60, maybePct: 20, noPct: 20 });
  });

  it("averages each rating dimension to one decimal", () => {
    const hook = rep.ratings.find((r) => r.key === "hook")!;
    expect(hook.avg).toBe(3.6);
    expect(hook.min).toBe(2);
    expect(hook.max).toBe(5);
    expect(rep.overallAvg).toBe(3.6);
  });

  it("builds a drop-off heatmap and engagement curve", () => {
    expect(rep.paragraphs.map((p) => p.dropoffs)).toEqual([0, 2, 1, 0]);
    expect(rep.paragraphs.map((p) => p.engaged)).toEqual([5, 3, 2, 2]);
    expect(rep.paragraphs[1].heat).toBeCloseTo(0.4);
    expect(rep.biggestDropoff).toEqual({ idx: 1, count: 2 });
    expect(rep.dropoffCount).toBe(3);
  });

  it("aggregates reactions per paragraph with anonymous labels", () => {
    expect(rep.paragraphs[3].reactions.love).toBe(1);
    expect(rep.paragraphs[3].highlights[0].reader).toBe("קורא/ת 2");
  });

  it("anonymizes and trims reader answers", () => {
    expect(rep.readers.map((r) => r.label)).toEqual(["קורא/ת 1", "קורא/ת 2", "קורא/ת 3", "קורא/ת 4", "קורא/ת 5"]);
    expect(rep.readers[0].about).toBe("על a");
    expect(JSON.stringify(rep)).not.toContain("reader_id");
  });

  it("averages scroll depth", () => {
    expect(rep.avgScrollPct).toBe(90);
  });

  it("handles an empty panel (deadline passed with no readers)", () => {
    const empty = computeReport(base([]));
    expect(empty.readerCount).toBe(0);
    expect(empty.continueStats.yesPct).toBe(0);
    expect(empty.overallAvg).toBe(0);
    expect(empty.biggestDropoff).toBeNull();
    expect(empty.paragraphs.every((p) => p.heat === 0)).toBe(true);
  });
});

describe("segmentParagraph", () => {
  it("splits text into highlighted and plain runs", () => {
    const segs = segmentParagraph("abcdefgh", [
      { start: 2, end: 5, reaction: "love" },
      { start: 4, end: 7, reaction: "bored" },
    ]);
    expect(segs).toEqual([
      { text: "ab", reactions: [] },
      { text: "cd", reactions: ["love"] },
      { text: "e", reactions: ["love", "bored"] },
      { text: "fg", reactions: ["bored"] },
      { text: "h", reactions: [] },
    ]);
  });
  it("clamps out-of-range offsets", () => {
    expect(segmentParagraph("abc", [{ start: -3, end: 99, reaction: "love" }])).toEqual([{ text: "abc", reactions: ["love"] }]);
  });
});
