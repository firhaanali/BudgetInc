import { describe, expect, it } from "vitest";
import { installmentProgress, matchPayment, nextDue, occurrences, salaryCovered, settles, type Recurring } from "./schedule";
import { wibDate } from "./time";

const shoes: Recurring = {
  id: 5,
  name: "Sepatu kerja",
  kind: "installment",
  amount: 311_525,
  category: "Belanja",
  day_of_month: 2,
  start_month: "2027-01-01",
  end_month: "2027-03-01",
  active: true,
  account: "Payroll",
  track_from: wibDate(2026, 10, 29),
  autopay: false,
  paid: [],
};

// Rent due on the 15th, paid by hand, tracked since late November 2026
const rent: Recurring = {
  ...shoes,
  id: 3,
  name: "Kos",
  kind: "bill",
  amount: 1_500_000,
  category: "Tempat Tinggal",
  day_of_month: 15,
  start_month: "2026-12-01",
  end_month: null,
};

describe("occurrences", () => {
  it("clamps day 31 to the last day of short months", () => {
    const rent = { ...shoes, day_of_month: 31, start_month: "2027-01-01", end_month: null };
    const dates = occurrences(rent, wibDate(2027, 1, 1), wibDate(2027, 2, 1));
    expect(dates).toEqual([wibDate(2027, 1, 28, 7)]);
  });

  it("stays inside the start and end months", () => {
    expect(occurrences(shoes, wibDate(2026, 10, 1), wibDate(2027, 5, 1))).toHaveLength(3);
  });
});

describe("installmentProgress", () => {
  it("counts every payment as left before the first one", () => {
    expect(installmentProgress(shoes)).toMatchObject({ total: 3, remaining: 3, paid: 0 });
  });

  it("counts payments left mid-way", () => {
    const paid = { ...shoes, paid: ["2027-01", "2027-02"] };
    expect(installmentProgress(paid)).toMatchObject({ total: 3, remaining: 1, paid: 2, remainingAmount: 311_525 });
  });

  it("still counts an overdue unpaid payment as remaining", () => {
    expect(installmentProgress({ ...shoes, paid: ["2027-01"] })).toMatchObject({ remaining: 2, paid: 1 });
  });

  it("is null for subscriptions without an end", () => {
    expect(installmentProgress({ ...shoes, end_month: null })).toBeNull();
  });
});

describe("paid months", () => {
  it("skips a month paid early", () => {
    const paid = { ...rent, paid: ["2026-12"] };
    expect(occurrences(paid, wibDate(2026, 11, 10), wibDate(2027, 1, 1))).toEqual([wibDate(2027, 0, 15, 7)]);
  });

  it("keeps an overdue unpaid month as the next due date", () => {
    expect(nextDue(rent, wibDate(2027, 0, 2))).toEqual(wibDate(2026, 11, 15, 7));
  });
});

describe("settles", () => {
  it("settles this month when paid before the due date", () => {
    expect(settles(rent, wibDate(2026, 11, 10))).toEqual(wibDate(2026, 11, 15, 7));
  });

  it("settles last month when paid late", () => {
    expect(settles(rent, wibDate(2027, 0, 2))).toEqual(wibDate(2026, 11, 15, 7));
  });

  it("settles next month when this month is already paid", () => {
    expect(settles({ ...rent, paid: ["2026-12"] }, wibDate(2026, 11, 28))).toEqual(wibDate(2027, 0, 15, 7));
  });

  it("settles nothing outside the window", () => {
    expect(settles({ ...rent, paid: ["2026-12", "2027-01"] }, wibDate(2026, 11, 28))).toBeNull();
  });
});

describe("matchPayment", () => {
  const motor: Recurring = { ...rent, id: 1, name: "Cicilan motor", kind: "installment", amount: 1_324_500, category: "Cicilan", day_of_month: 25, start_month: "2026-11-01", end_month: "2027-01-01" };
  const icloud: Recurring = { ...rent, id: 4, name: "iCloud", kind: "subscription", amount: 15_000, category: "Langganan", day_of_month: 30, autopay: true };
  const paidOn = wibDate(2026, 11, 24);

  it("matches the same category and exact amount", () => {
    expect(matchPayment([rent, motor], { amount: 1_324_500, category: "Cicilan", occurred_at: paidOn })?.r.id).toBe(1);
  });

  it("matches a payment the AI filed under a loose category", () => {
    expect(matchPayment([rent, motor], { amount: 1_324_500, category: "Transfer Keluar", occurred_at: paidOn })?.r.id).toBe(1);
  });

  it("ignores a different specific category", () => {
    expect(matchPayment([motor], { amount: 1_324_500, category: "Belanja", occurred_at: paidOn })).toBeNull();
  });

  it("ignores an amount that is not exact", () => {
    expect(matchPayment([motor], { amount: 1_324_000, category: "Cicilan", occurred_at: paidOn })).toBeNull();
  });

  it("leaves automatic charges to the scheduler", () => {
    expect(matchPayment([icloud], { amount: 15_000, category: "Langganan", occurred_at: paidOn })).toBeNull();
  });

  it("follows an explicit choice whatever the amount", () => {
    expect(matchPayment([rent, motor], { amount: 1_600_000, category: "Tempat Tinggal", occurred_at: paidOn }, 3)?.r.id).toBe(3);
  });
});

describe("salaryCovered", () => {
  const payday = wibDate(2026, 11, 23, 2);

  it("counts a salary that came in five days early", () => {
    expect(salaryCovered(payday, [wibDate(2026, 11, 18, 8)])).toBe(true);
  });

  it("counts a salary that came in a few days late", () => {
    expect(salaryCovered(payday, [wibDate(2026, 11, 28, 9)])).toBe(true);
  });

  it("ignores the salary of the month before", () => {
    expect(salaryCovered(payday, [wibDate(2026, 10, 24, 2)])).toBe(false);
  });

  it("is not covered without any recorded salary", () => {
    expect(salaryCovered(payday, [])).toBe(false);
  });
});
