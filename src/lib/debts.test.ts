import { describe, expect, it } from "vitest";
import { friendLedger, type DebtAccount, type DebtTx } from "./debts";

const accounts: DebtAccount[] = [
  { name: "Piutang Rheza", kind: "owed" },
  { name: "Utang Rheza", kind: "owe" },
  { name: "Piutang Iqbal", kind: "owed" },
];
const tx = (day: number, amount: number, account: string | null, to_account: string | null, note: string | null, merchant: string | null = null): DebtTx => ({
  amount, account, to_account, note, merchant, occurred_at: new Date(Date.UTC(2026, 11, day, 6)),
});

// The real history up to 12 Dec 2026
const history = [
  tx(5, 30_000, "Shopee PayLater", "Piutang Rheza", "Bayarin Rheza ngopi di FNF"),
  tx(5, 37_000, "Shopee PayLater", "Piutang Iqbal", "Bayarin Iqbal ngopi di FNF"),
  tx(8, 30_000, "Piutang Rheza", "Payroll", "Pelunasan piutang rheza"),
  tx(12, 182_490, "BCA", "Piutang Iqbal", "Bayarin Iqbal makan"),
  tx(12, 118_965, "BCA", "Piutang Rheza", "Bayarin Rheza makan"),
  tx(13, 42_356, "Utang Rheza", null, null, "MUYEN COFFEE"),
];

describe("friendLedger", () => {
  it("nets what a friend owes against what the user owes them", () => {
    const rheza = friendLedger(accounts, history).find((f) => f.person === "Rheza")!;
    expect(rheza).toMatchObject({ net: 76_609, owed: 118_965, owe: 42_356 });
  });

  it("lists only the entries since the debt was last settled", () => {
    const rheza = friendLedger(accounts, history).find((f) => f.person === "Rheza")!;
    expect(rheza.entries.map((e) => [e.note, e.amount])).toEqual([
      ["Bayarin Rheza makan", 118_965],
      ["MUYEN COFFEE", -42_356],
    ]);
  });

  it("keeps a one-sided debt with all its entries", () => {
    const iqbal = friendLedger(accounts, history).find((f) => f.person === "Iqbal")!;
    expect(iqbal).toMatchObject({ net: 219_490, owe: 0 });
    expect(iqbal.entries).toHaveLength(2);
  });

  it("drops a friend once both sides are netted and settled", () => {
    const settled = [
      ...history,
      tx(14, 42_356, "Piutang Rheza", "Utang Rheza", "Saling potong utang Rheza"),
      tx(14, 76_609, "Piutang Rheza", "Payroll", "Pelunasan piutang rheza"),
    ];
    expect(friendLedger(accounts, settled).map((f) => f.person)).toEqual(["Iqbal"]);
  });

  it("shows the user owing a friend as a negative net", () => {
    const owing = friendLedger(accounts, [tx(13, 50_000, "Utang Rheza", null, "Makan")]);
    expect(owing).toEqual([expect.objectContaining({ person: "Rheza", net: -50_000, owe: 50_000, owed: 0 })]);
  });
});
