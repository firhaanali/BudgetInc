import { describe, expect, it } from "vitest";
import { billsFromHistory, creditDue, dueDateFor } from "./credit";
import type { AccountBalance } from "./accounts";
import type { Recurring } from "./schedule";
import { wibDate } from "./time";

const paylater: AccountBalance = {
  name: "Shopee PayLater",
  kind: "credit",
  due_day: 31,
  close_day: null,
  balance: null,
  opening_balance: -2_100_000,
  balance_at: wibDate(2026, 10, 29, 18, 16),
};

const claude: Recurring = {
  id: 2,
  name: "Claude",
  kind: "subscription",
  amount: 349_900,
  category: "Langganan",
  day_of_month: 29,
  start_month: "2026-11-01",
  end_month: null,
  active: true,
  account: "Shopee PayLater",
  track_from: wibDate(2026, 10, 1),
  autopay: true,
  paid: [],
};

describe("dueDateFor", () => {
  it("bills this month's use on the due day of next month", () => {
    expect(dueDateFor(wibDate(2026, 10, 29), { due_day: 31, close_day: null })).toEqual(wibDate(2026, 11, 31, 12));
  });

  it("clamps the due day to short months", () => {
    expect(dueDateFor(wibDate(2027, 0, 15), { due_day: 31, close_day: null })).toEqual(wibDate(2027, 1, 28, 12));
  });

  const shopee = { due_day: 31, close_day: 20 };
  it("bills use up to the closing day on the same month's due day", () => {
    expect(dueDateFor(wibDate(2026, 11, 2), shopee)).toEqual(wibDate(2026, 11, 31, 12));
    expect(dueDateFor(wibDate(2026, 11, 20, 23), shopee)).toEqual(wibDate(2026, 11, 31, 12));
    expect(dueDateFor(wibDate(2026, 10, 29), shopee)).toEqual(wibDate(2026, 11, 31, 12));
  });

  it("moves use after the closing day to the next statement", () => {
    expect(dueDateFor(wibDate(2026, 11, 21), shopee)).toEqual(wibDate(2027, 0, 31, 12));
  });

  it("puts the due date in the month after closing when it comes before the closing day", () => {
    expect(dueDateFor(wibDate(2026, 11, 10), { due_day: 5, close_day: 25 })).toEqual(wibDate(2027, 0, 5, 12));
  });
});

describe("billsFromHistory", () => {
  it("keeps the entered balance as the bill of the month it was entered", () => {
    expect(billsFromHistory(paylater, [])).toEqual([
      { account: "Shopee PayLater", amount: 2_100_000, due: wibDate(2026, 11, 31, 12) },
    ]);
  });

  it("settles the oldest month first and leaves newer charges", () => {
    const bills = billsFromHistory(paylater, [
      { type: "transfer", amount: 1_000_000, account: "Payroll", to_account: "Shopee PayLater", occurred_at: wibDate(2026, 11, 10) },
      { type: "expense", amount: 349_900, account: "Shopee PayLater", to_account: null, occurred_at: wibDate(2026, 11, 29, 7) },
    ]);
    expect(bills).toEqual([
      { account: "Shopee PayLater", amount: 1_100_000, due: wibDate(2026, 11, 31, 12) },
      { account: "Shopee PayLater", amount: 349_900, due: wibDate(2027, 0, 31, 12) },
    ]);
  });

  it("returns nothing for cash accounts", () => {
    expect(billsFromHistory({ ...paylater, kind: "cash" }, [])).toEqual([]);
  });
});

describe("creditDue", () => {
  const now = wibDate(2026, 10, 29, 20);
  const bills = billsFromHistory(paylater, []);
  const recs = [{ r: claude, terms: { due_day: 31, close_day: null } }];

  it("does not count a bill due after payday in the current period", () => {
    expect(creditDue(bills, recs, now, now, wibDate(2026, 11, 23, 2))).toBe(0);
  });

  it("counts it in the period where it falls due, without next month's subscription", () => {
    expect(creditDue(bills, recs, now, wibDate(2026, 11, 23, 2), wibDate(2027, 0, 25, 2))).toBe(2_100_000);
  });

  it("treats an overdue bill as owed now", () => {
    const later = wibDate(2027, 0, 5);
    expect(creditDue(bills, [], later, later, wibDate(2027, 0, 25, 2))).toBe(2_100_000);
  });
});
