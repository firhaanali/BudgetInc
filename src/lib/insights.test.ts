import { describe, expect, it } from "vitest";
import { wholePercents } from "./insights";

describe("wholePercents", () => {
  it("adds up to 100 when rounding each share would give 101", () => {
    expect(wholePercents([75_000, 45_000])).toEqual([63, 37]);
  });

  it("gives leftover points to the largest remainders", () => {
    expect(wholePercents([1, 1, 1])).toEqual([34, 33, 33]);
    expect(wholePercents([0, 0])).toEqual([0, 0]);
  });
});
