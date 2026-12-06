import { describe, expect, it } from "vitest";
import { summarizeInvestment } from "./investment-math";

const d = (day: number) => new Date(Date.UTC(2026, 11, day));

describe("summarizeInvestment", () => {
  it("uses the capital as value until a value is entered", () => {
    const r = summarizeInvestment([{ amount: 500_000, at: d(23) }], null, 10_000_000);
    expect(r).toMatchObject({ capital: 500_000, value: 500_000, gain: 0, progress: 0.05 });
  });

  it("measures the gain against the capital", () => {
    const r = summarizeInvestment([{ amount: 500_000, at: d(23) }], { value: 503_000, recorded_at: d(30) }, null);
    expect(r.gain).toBe(3_000);
    expect(r.gainRate).toBeCloseTo(0.006);
  });

  it("adds buys made after the last entered value", () => {
    const flows = [{ amount: 500_000, at: d(1) }, { amount: 300_000, at: d(20) }];
    const r = summarizeInvestment(flows, { value: 510_000, recorded_at: d(10) }, null);
    expect(r).toMatchObject({ capital: 800_000, value: 810_000, gain: 10_000 });
  });

  it("ignores a withdrawal of something bought before tracking", () => {
    const flows = [{ amount: -724_000, at: d(7) }, { amount: 500_000, at: d(23) }];
    expect(summarizeInvestment(flows, null, null).capital).toBe(500_000);
  });
});
