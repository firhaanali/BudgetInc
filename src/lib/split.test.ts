import { describe, expect, it } from "vitest";
import { ME, shareText, splitBill, toPortions } from "./split";

// The receipt from 12 Dec 2026: 5% service and 10% PB1 on top of the subtotal
const lines = [
  { name: "NIKU Truffle L", price: 94_000, people: ["Rheza"] },
  { name: "MIX Kabayaki L", price: 129_000, people: [ME] },
  { name: "MIX Truffle L", price: 149_000, people: ["Iqbal"] },
  { name: "Infused Water (1/2)", price: 9_000, people: ["Iqbal"] },
  { name: "Infused Water (2/2)", price: 9_000, people: ["Rheza"] },
  { name: "Ocha", price: 9_000, people: [ME] },
];
const extras = { service: 19_950, tax: 41_895, discount: 0 };

describe("splitBill", () => {
  it("splits the receipt by what each person ordered", () => {
    const { subtotal, total, shares } = splitBill(lines, extras);
    expect(subtotal).toBe(399_000);
    expect(total).toBe(460_845);
    expect(Object.fromEntries(shares)).toEqual({ [ME]: 159_390, Iqbal: 182_490, Rheza: 118_965 });
  });

  it("always adds up to the total after rounding", () => {
    const odd = [
      { name: "A", price: 10_000, people: [ME, "Iqbal", "Rheza"] },
      { name: "B", price: 7_001, people: ["Iqbal"] },
    ];
    const { total, shares } = splitBill(odd, { service: 333, tax: 1_777, discount: 500 });
    expect([...shares.values()].reduce((s, v) => s + v, 0)).toBe(total);
  });

  it("shares a portion evenly between the people on it", () => {
    const { shares } = splitBill([{ name: "Pizza", price: 90_000, people: [ME, "Iqbal", "Rheza"] }], { service: 0, tax: 0, discount: 0 });
    expect([...shares.values()]).toEqual([30_000, 30_000, 30_000]);
  });

  it("takes a discount off each share", () => {
    const { shares } = splitBill(
      [
        { name: "A", price: 60_000, people: [ME] },
        { name: "B", price: 40_000, people: ["Iqbal"] },
      ],
      { service: 0, tax: 0, discount: 10_000 },
    );
    expect(Object.fromEntries(shares)).toEqual({ [ME]: 54_000, Iqbal: 36_000 });
  });
});

describe("toPortions", () => {
  it("makes one line per portion, assigned to the user first", () => {
    expect(toPortions([{ name: "Infused Water", qty: 2, price: 9_000 }, { name: "Ocha", qty: 1, price: 9_000 }])).toEqual([
      { name: "Infused Water (1/2)", price: 9_000, people: [ME] },
      { name: "Infused Water (2/2)", price: 9_000, people: [ME] },
      { name: "Ocha", price: 9_000, people: [ME] },
    ]);
  });
});

describe("shareText", () => {
  it("lists each friend's order and share, the user last", () => {
    const { total, shares } = splitBill(lines, extras);
    const text = shareText({ place: "", date: "12 Des", lines, shares, total, payer: ME });
    expect(text.replace(/\u00a0/g, " ").split("\n")).toEqual([
      "Patungan 12 Des",
      "• Rheza: NIKU Truffle L, Infused Water = *Rp 118.965*",
      "• Iqbal: MIX Truffle L, Infused Water = *Rp 182.490*",
      "• Saya: MIX Kabayaki L, Ocha = *Rp 159.390*",
      "Total Rp 460.845, sudah termasuk service dan pajak. Sudah saya bayar dulu ya",
    ]);
  });
});
