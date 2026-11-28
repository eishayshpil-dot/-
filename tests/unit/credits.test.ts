import { describe, expect, it } from "vitest";
import { canAfford, noteMeetsMinimum, partialRefund, readingsNeeded } from "@/lib/credits";

describe("canAfford", () => {
  it("allows when balance covers cost", () => {
    expect(canAfford(5, 5)).toEqual({ ok: true });
    expect(canAfford(9, 5)).toEqual({ ok: true });
  });
  it("reports how much is missing", () => {
    expect(canAfford(2, 5)).toEqual({ ok: false, missing: 3 });
    expect(canAfford(0, 8)).toEqual({ ok: false, missing: 8 });
  });
});

describe("readingsNeeded", () => {
  it("rounds up to whole readings", () => {
    expect(readingsNeeded(3, 1)).toBe(3);
    expect(readingsNeeded(3, 2)).toBe(2);
    expect(readingsNeeded(0, 1)).toBe(0);
  });
  it("is infinite when readings pay nothing", () => {
    expect(readingsNeeded(1, 0)).toBe(Infinity);
  });
});

describe("partialRefund (mirrors SQL partial_refund)", () => {
  it("refunds the unread share, rounded down", () => {
    expect(partialRefund(5, 5, 3)).toBe(2);
    expect(partialRefund(8, 8, 5)).toBe(3);
    expect(partialRefund(5, 5, 0)).toBe(5);
    expect(partialRefund(5, 5, 5)).toBe(0);
    expect(partialRefund(5, 8, 3)).toBe(3); // floor(5*5/8)=3
  });
  it("never refunds more than cost or less than zero", () => {
    expect(partialRefund(5, 5, 7)).toBe(0);
    expect(partialRefund(5, 0, 0)).toBe(0);
  });
});

describe("noteMeetsMinimum", () => {
  it("ignores surrounding whitespace", () => {
    expect(noteMeetsMinimum("  " + "א".repeat(124) + "  ", 125)).toBe(false);
    expect(noteMeetsMinimum("א".repeat(125), 125)).toBe(true);
  });
});
