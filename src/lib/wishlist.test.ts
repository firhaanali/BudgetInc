import { describe, expect, it } from "vitest";
import { allocate, salaryAccountPlan } from "./wishlist";
import { periodOf, wibDate } from "./time";

const period = periodOf(wibDate(2026, 10, 29, 12));

describe("allocate", () => {
  it("funds items in order so two items are not both called affordable", () => {
    const v = allocate([{ price: 300_000 }, { price: 300_000 }, { price: 1_000_000 }], 500_000, 400_000, period);
    expect(v[0]).toEqual({ kind: "now" });
    expect(v[1]).toMatchObject({ kind: "wait", periods: 1 });
    expect(v[2]).toMatchObject({ kind: "wait", periods: 3 });
  });

  it("covers a negative spendable amount before anything else", () => {
    expect(allocate([{ price: 100_000 }], -300_000, 200_000, period)[0]).toMatchObject({ kind: "wait", periods: 2 });
  });

  it("says out of reach when there is no surplus", () => {
    expect(allocate([{ price: 100_000 }], 0, 0, period)[0]).toEqual({ kind: "no" });
  });
});

describe("salaryAccountPlan", () => {
  const accounts = [{ name: "Payroll", balance: 5_365_647 }, { name: "Cash", balance: 1_210_000 }];
  const due = [
    { name: "Tagihan Shopee PayLater", due: wibDate(2026, 11, 31, 12), amount: 2_492_708 },
    { name: "Sepatu kerja", due: wibDate(2027, 0, 2, 7), amount: 311_525, account: "Payroll" },
    { name: "Arisan", due: wibDate(2027, 0, 3, 7), amount: 100_000, account: "Cash" },
    { name: "Kos", due: wibDate(2027, 0, 15, 7), amount: 1_500_000, account: "Payroll" },
  ];

  it("keeps the bills still ahead and frees the rest", () => {
    const plan = salaryAccountPlan(accounts, due, "Payroll")!;
    expect(plan.bills.map((b) => [b.name, b.keep])).toEqual([
      ["Tagihan Shopee PayLater", 4_304_233],
      ["Sepatu kerja", 1_811_525],
      ["Kos", 1_500_000],
    ]);
    expect(plan.free).toBe(1_061_414);
  });

  it("is null without a known salary account balance", () => {
    expect(salaryAccountPlan([{ name: "Payroll", balance: null }], due, "Payroll")).toBeNull();
  });
});
