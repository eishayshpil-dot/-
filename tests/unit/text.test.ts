import { describe, expect, it } from "vitest";
import { countWords, countWordsInParagraphs, paragraphize, readingMinutes, wordLimitState } from "@/lib/text";

describe("paragraphize", () => {
  it("splits on line breaks and drops empty lines", () => {
    expect(paragraphize("שורה ראשונה\n\n\nשורה  שנייה\r\n  שלישית  ")).toEqual(["שורה ראשונה", "שורה שנייה", "שלישית"]);
  });
  it("normalizes non-breaking spaces", () => {
    expect(paragraphize("א ב")).toEqual(["א ב"]);
  });
});

describe("countWords", () => {
  it("counts Hebrew words separated by any whitespace", () => {
    expect(countWords("המפתח עדיין היה  מתחת\tלעציץ")).toBe(5);
    expect(countWords("   ")).toBe(0);
    expect(countWordsInParagraphs(["אחת שתיים", "שלוש"])).toBe(3);
  });
});

describe("readingMinutes / wordLimitState", () => {
  it("estimates reading time with a 1-minute floor", () => {
    expect(readingMinutes(10)).toBe(1);
    expect(readingMinutes(3600)).toBe(20);
  });
  it("classifies against limits", () => {
    expect(wordLimitState(2999, 3000, 5000)).toBe("too_short");
    expect(wordLimitState(4000, 3000, 5000)).toBe("ok");
    expect(wordLimitState(5001, 3000, 5000)).toBe("too_long");
  });
});
