import { describe, expect, it } from "vitest";
import { installmentProgress, nextDue, occurrences, settles, type Recurring } from "./schedule";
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
