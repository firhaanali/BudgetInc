import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_PAY_RULE, payday, periodDays, periodOf, plannedPayday, salaryFor, setPayRule, setSalaryDays, shiftPeriod, wibDate } from "./time";

const wib = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 16).replace("T", " ");

describe("payday", () => {
  it("is the 25th at 02:00 WIB, moved back past weekends and holidays (2026)", () => {
    const days = Array.from({ length: 12 }, (_, m) => wib(payday(2026, m)).slice(5));
    expect(days).toEqual([
      "01-23 02:00", // 25 Jan is a Sunday
      "02-25 02:00",
      "03-25 02:00",
      "04-24 02:00", // Saturday
      "05-25 02:00",
      "06-25 02:00",
      "07-24 02:00", // Saturday
      "08-24 02:00", // 25 Aug is Maulid Nabi
      "09-25 02:00",
      "10-23 02:00", // Sunday
      "11-25 02:00",
      "12-23 02:00", // 24 Dec cuti bersama, 25 Dec Christmas
    ]);
  });

  it("skips a weekend followed by collective leave (Dec 2027)", () => {
    expect(wib(payday(2027, 11))).toBe("2027-12-23 02:00");
  });
});

describe("periodOf", () => {
  it("starts a new period exactly at payday 02:00", () => {
    expect(periodOf(wibDate(2026, 10, 25, 2)).start).toEqual(payday(2026, 10));
    expect(periodOf(wibDate(2026, 10, 25, 1, 59)).start).toEqual(payday(2026, 9));
  });

  it("ends at the next payday", () => {
    const p = periodOf(wibDate(2026, 10, 29, 20));
    expect(p.end).toEqual(payday(2026, 11));
    expect(shiftPeriod(p, 1).start).toEqual(p.end);
    expect(shiftPeriod(p, -1).end).toEqual(p.start);
  });
});

describe("salary that came in on another day", () => {
  afterEach(() => setSalaryDays([]));
  const early = wibDate(2026, 11, 18, 8, 18);

  it("starts the period on the day an early salary came in", () => {
    setSalaryDays([early]);
    expect(wib(payday(2026, 11))).toBe("2026-12-18 00:00");
    const p = periodOf(wibDate(2026, 11, 19, 12));
    expect(wib(p.start)).toBe("2026-12-18 00:00");
    expect(wib(p.end)).toBe("2027-01-25 02:00");
    expect(wib(periodOf(wibDate(2026, 11, 17, 12)).end)).toBe("2026-12-18 00:00");
  });

  it("starts the period on the day a late salary came in", () => {
    setSalaryDays([wibDate(2026, 11, 28, 9)]);
    expect(wib(periodOf(wibDate(2026, 11, 26, 12)).end)).toBe("2026-12-28 00:00");
  });

  it("keeps the planned payday for other months", () => {
    setSalaryDays([early]);
    expect(payday(2026, 10)).toEqual(plannedPayday(2026, 10));
    expect(payday(2027, 0)).toEqual(plannedPayday(2027, 0));
  });

  it("matches a salary only within two weeks of the planned payday", () => {
    const planned = plannedPayday(2026, 11);
    expect(salaryFor(planned, [early])).toEqual(early);
    expect(salaryFor(planned, [wibDate(2026, 10, 24, 2)])).toBeNull();
    expect(salaryFor(planned, [])).toBeNull();
  });

  it("picks the recorded salary closest to the planned payday", () => {
    const closer = wibDate(2026, 11, 22, 9);
    expect(salaryFor(plannedPayday(2026, 11), [early, closer])).toEqual(closer);
  });
});

describe("other payday rules", () => {
  afterEach(() => setPayRule(DEFAULT_PAY_RULE));

  it("moves the 1st back into the previous month and keeps periods continuous", () => {
    setPayRule({ day: 1, shift: "before" });
    expect(wib(payday(2027, 0))).toBe("2026-12-31 02:00"); // 1 Jan is New Year
    const p = periodOf(wibDate(2027, 0, 15));
    expect(wib(p.start)).toBe("2026-12-31 02:00");
    expect(wib(p.end)).toBe("2027-02-01 02:00");
    expect(periodOf(wibDate(2026, 11, 31, 12)).start).toEqual(p.start);
  });

  it("moves forward into the next month when paid after a day off", () => {
    setPayRule({ day: 31, shift: "after" });
    expect(wib(payday(2027, 0))).toBe("2027-02-01 02:00"); // 31 Jan is a Sunday
    expect(wib(payday(2027, 1))).toBe("2027-03-01 02:00"); // 28 Feb is a Sunday
    const p = periodOf(wibDate(2027, 1, 15));
    expect(wib(p.start)).toBe("2027-02-01 02:00");
    expect(shiftPeriod(p, -1).end).toEqual(p.start);
  });

  it("uses the last day of short months and can ignore days off", () => {
    setPayRule({ day: 31, shift: "none" });
    expect(wib(payday(2027, 1))).toBe("2027-02-28 02:00");
    expect(wib(payday(2027, 0))).toBe("2027-01-31 02:00");
  });
});

describe("periodDays", () => {
  const p = periodOf(wibDate(2026, 10, 29, 12));

  it("counts whole WIB calendar days", () => {
    expect(periodDays(p, wibDate(2026, 10, 29, 20))).toEqual({ total: 28, elapsed: 5, remaining: 23 });
  });

  it("stays the same for the whole day so projections do not drift", () => {
    expect(periodDays(p, wibDate(2026, 10, 29, 0, 1))).toEqual(periodDays(p, wibDate(2026, 10, 29, 23, 59)));
  });

  it("is clamped to the period", () => {
    expect(periodDays(p, wibDate(2027, 0, 30)).elapsed).toBe(28);
    expect(periodDays(p, p.start).elapsed).toBe(1);
  });
});
