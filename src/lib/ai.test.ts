import { describe, expect, it } from "vitest";
import { normalizeParsed } from "./ai";

const now = new Date("2026-11-29T13:00:00Z");

describe("normalizeParsed", () => {
  it("drops non-positive or invalid amounts and rounds the rest", () => {
    const out = normalizeParsed([{ type: "expense", amount: -5 }, { type: "expense", amount: "abc" }, { type: "expense", amount: 25000.4 }], now);
    expect(out.map((t) => t.amount)).toEqual([25000]);
  });

  it("maps unknown categories to a safe default per type", () => {
    const [e, i] = normalizeParsed([
      { type: "expense", amount: 1, category: "Gaming" },
      { type: "income", amount: 1, category: "Bonus" },
    ], now);
    expect(e.category).toBe("Lainnya");
    expect(i.category).toBe("Pemasukan Lain");
  });

  it("keeps the destination only for transfers", () => {
    const [t, e] = normalizeParsed([
      { type: "transfer", amount: 500000, account: "Payroll", to_account: "BCA" },
      { type: "expense", amount: 1, to_account: "BCA" },
    ], now);
    expect(t).toMatchObject({ category: "Pindah Dana", to_account: "BCA" });
    expect(e.to_account).toBeNull();
  });

  it("ignores dates in the future and unparseable dates", () => {
    const out = normalizeParsed([
      { type: "expense", amount: 1, occurred_at: "2026-12-30T10:00:00+07:00" },
      { type: "expense", amount: 1, occurred_at: "kemarin" },
      { type: "expense", amount: 1, occurred_at: "2026-11-28T12:00:00+07:00" },
    ], now);
    expect(out.map((t) => t.occurred_at?.toISOString() ?? null)).toEqual([null, null, "2026-11-28T05:00:00.000Z"]);
  });

  it("trims text, caps its length and rejects non-strings", () => {
    const [t] = normalizeParsed([{ type: "expense", amount: 1, merchant: 42, note: `  ${"x".repeat(200)}  ` }], now);
    expect(t.merchant).toBeNull();
    expect(t.note).toHaveLength(120);
  });
});
