import { describe, expect, it } from "vitest";
import { billMessage, debtMessage, forFriend, normalizePhone, placeOf, waLink } from "./whatsapp";
import { ME, breakdownOf, splitBill } from "./split";

const plain = (s: string) => s.replace(/ /g, " ");

describe("normalizePhone", () => {
  it("turns every common Indonesian form into 62", () => {
    for (const raw of ["0812-3456-7890", "+62 812 3456 7890", "6281234567890", "81234567890"]) {
      expect(normalizePhone(raw)).toBe("6281234567890");
    }
  });

  it("rejects numbers that are too short or not Indonesian", () => {
    expect(normalizePhone("0812")).toBeNull();
    expect(normalizePhone("+1 415 555 0100")).toBeNull();
    expect(normalizePhone("")).toBeNull();
  });
});

describe("waLink", () => {
  it("opens one chat when the number is known and the picker otherwise", () => {
    expect(waLink("6281234567890", "a b")).toBe("https://wa.me/6281234567890?text=a%20b");
    expect(waLink(null, "a")).toBe("https://wa.me/?text=a");
  });
});

describe("billMessage", () => {
  const lines = [
    { name: "NIKU Truffle L", price: 94_000, people: ["Rheza"] },
    { name: "MIX Kabayaki L", price: 129_000, people: [ME] },
    { name: "MIX Truffle L", price: 149_000, people: ["Iqbal"] },
    { name: "Infused Water (1/2)", price: 9_000, people: ["Iqbal"] },
    { name: "Infused Water (2/2)", price: 9_000, people: ["Rheza"] },
    { name: "Ocha", price: 9_000, people: [ME] },
  ];
  const extras = { service: 19_950, tax: 41_895, discount: 0 };
  const { shares } = splitBill(lines, extras);

  it("shows each item, the fees with their rates and older debt", () => {
    const breakdown = breakdownOf(lines, extras, "Iqbal", shares.get("Iqbal")!);
    const open = [{ note: "Bayarin Iqbal ngopi di FNF", amount: 37_000 }, { note: "Obihiro", amount: 182_490 }];
    const text = billMessage({ place: "Obihiro", date: "12 Des", breakdown, net: 219_490, open, friendPaid: false });
    expect(plain(text).split("\n")).toEqual([
      "Obihiro, 12 Des",
      "• MIX Truffle L: Rp 149.000",
      "• Infused Water: Rp 9.000",
      "Service 5%: Rp 7.900",
      "Pajak 10%: Rp 16.590",
      "Total *Rp 182.490*",
      "FNF Rp 37.000 + Obihiro Rp 182.490 = *Rp 219.490*",
    ]);
  });

  it("tells the friend who paid only the user's part", () => {
    const breakdown = breakdownOf(lines, extras, ME, shares.get(ME)!);
    const text = billMessage({ place: "Obihiro", date: "12 Des", breakdown, net: -159_390, open: [], friendPaid: true });
    expect(plain(text).split("\n")).toEqual([
      "Obihiro, 12 Des",
      "• MIX Kabayaki L: Rp 129.000",
      "• Ocha: Rp 9.000",
      "Service 5%: Rp 6.900",
      "Pajak 10%: Rp 14.490",
      "Total *Rp 159.390*",
    ]);
  });

  it("keeps the lines adding up when a shared item does not split evenly", () => {
    const odd = [{ name: "Pizza", price: 100_000, people: [ME, "Iqbal", "Rheza"] }];
    const ex = { service: 5_000, tax: 10_500, discount: 0 };
    const { shares: s } = splitBill(odd, ex);
    const b = breakdownOf(odd, ex, "Iqbal", s.get("Iqbal")!);
    expect(b.items[0].amount + b.service + b.tax - b.discount).toBe(s.get("Iqbal"));
  });
});

describe("debtMessage", () => {
  it("shows both sides and the difference", () => {
    const text = debtMessage({
      net: 76_609,
      entries: [
        { at: new Date("2026-12-12T07:19:00Z"), note: "Bayarin Rheza makan", amount: 118_965 },
        { at: new Date("2026-12-12T07:58:00Z"), note: "Muyen Coffee", amount: -42_356 },
      ],
    });
    expect(plain(text).split("\n")).toEqual([
      "• 12 Des Makan: Rp 118.965",
      "• 12 Des Muyen Coffee: −Rp 42.356",
      "Total *Rp 76.609*",
    ]);
  });
});

describe("forFriend", () => {
  it("keeps only what the debt was for", () => {
    expect(forFriend("Bayarin Iqbal ngopi di FNF")).toBe("Ngopi di FNF");
    expect(forFriend("Bayarin Rheza")).toBe("Patungan");
    expect(forFriend("Dipinjam Iqbal")).toBe("Pinjam");
    expect(forFriend("MUYEN COFFEE")).toBe("MUYEN COFFEE");
  });
});

describe("placeOf", () => {
  it("keeps the place from a note", () => {
    expect(placeOf("Bayarin Iqbal ngopi di FNF")).toBe("FNF");
    expect(placeOf("Obihiro Nikudon")).toBe("Obihiro Nikudon");
    expect(placeOf("Bayarin Rheza makan")).toBe("Makan");
  });
});

describe("billMessage with debts both ways", () => {
  it("subtracts what the user owes from the open places", () => {
    const breakdown = { items: [{ name: "Ramen", amount: 50_000 }], service: 0, tax: 0, discount: 0, serviceRate: null, taxRate: null, total: 50_000 };
    const open = [{ note: "Obihiro", amount: 118_965 }, { note: "MUYEN COFFEE", amount: -42_356 }, { note: "Ramen Ya", amount: 50_000 }];
    const text = billMessage({ place: "Ramen Ya", date: "14 Des", breakdown, net: 126_609, open, friendPaid: false });
    expect(plain(text).split("\n").at(-1)).toBe("Obihiro Rp 118.965 − MUYEN COFFEE Rp 42.356 + Ramen Ya Rp 50.000 = *Rp 126.609*");
  });
});
