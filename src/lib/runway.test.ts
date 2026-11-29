import { describe, expect, it } from "vitest";
import { paydaysAfter, simulate } from "./runway";
import { payday, wibDate } from "./time";

const now = wibDate(2026, 10, 29, 20);
const nextPay = payday(2026, 11); // 23 Dec
const base = { now, payday: nextPay, horizonDays: 180 };

describe("simulate", () => {
  it("reports the money left before payday when it lasts", () => {
    // 23 days of spending until the day before payday (30 Nov .. 22 Dec).
    const r = simulate({ ...base, money: 1_000_000, dailyPace: 20_000, events: [] });
    expect(r.leftAtPayday).toBe(1_000_000 - 23 * 20_000);
  });

  it("finds the day a scheduled debit makes the balance negative", () => {
    const r = simulate({ ...base, money: 1_000_000, dailyPace: 0, events: [{ at: wibDate(2026, 11, 15, 7), amount: -1_500_000 }] });
    expect(r.emptyOn && wibDate(2026, 11, 15) <= r.emptyOn && r.emptyOn < wibDate(2026, 11, 16)).toBe(true);
  });

  it("counts a debit that was due earlier today but is not recorded yet", () => {
    const r = simulate({ ...base, money: 100_000, dailyPace: 0, events: [{ at: wibDate(2026, 10, 29, 7), amount: -200_000 }] });
    expect(r.emptyOn).not.toBeNull();
  });

  it("lets salary keep the balance positive after payday", () => {
    const events = paydaysAfter(now, 180).map((at) => ({ at, amount: 3_000_000 }));
    const r = simulate({ ...base, money: 1_000_000, dailyPace: 40_000, events });
    expect(r.emptyOn).toBeNull();
  });

  it("runs out without income at the expected pace", () => {
    const r = simulate({ ...base, money: 300_000, dailyPace: 100_000, events: [] });
    // 100k is spent on each day after today: gone after day 3, negative on day 4.
    expect(r.emptyOn?.getTime()).toBe(now.getTime() + 4 * 24 * 3600_000);
  });
});

describe("paydaysAfter", () => {
  it("lists upcoming paydays in order", () => {
    expect(paydaysAfter(now, 70)).toEqual([payday(2026, 11), payday(2027, 0)]);
  });
});
