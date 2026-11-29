import { describe, expect, it } from "vitest";
import { installmentProgress, occurrences, type Recurring } from "./schedule";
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
  it("counts payments left before the first one", () => {
    expect(installmentProgress(shoes, wibDate(2026, 10, 29))).toMatchObject({ total: 3, remaining: 3, paid: 0 });
  });

  it("counts payments left mid-way", () => {
    expect(installmentProgress(shoes, wibDate(2027, 1, 10))).toMatchObject({ total: 3, remaining: 1, paid: 2, remainingAmount: 311_525 });
  });

  it("is null for subscriptions without an end", () => {
    expect(installmentProgress({ ...shoes, end_month: null }, wibDate(2027, 0, 1))).toBeNull();
  });
});
