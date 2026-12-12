import { describe, expect, it } from "vitest";
import { billMessage, debtMessage, normalizePhone, waLink } from "./whatsapp";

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
  it("lists only that friend's order and adds older debt when there is some", () => {
    const text = billMessage({ person: "Iqbal", place: "Obihiro", date: "12 Des", items: ["MIX Truffle L", "Infused Water"], share: 182_490, net: 219_490, friendPaid: false });
    expect(plain(text).split("\n")).toEqual([
      "Halo Iqbal, rincian patungan Obihiro, 12 Des:",
      "• MIX Truffle L",
      "• Infused Water",
      "Bagian kamu *Rp 182.490* (sudah termasuk service dan pajak)",
      "Total yang belum dibayar sekarang *Rp 219.490*",
    ]);
  });

  it("tells the friend who paid what the user owes", () => {
    const text = billMessage({ person: "Rheza", place: "Muyen", date: "12 Des", items: ["Latte"], share: 42_356, net: -42_356, friendPaid: true });
    expect(plain(text)).toContain("Totalnya *Rp 42.356* (sudah termasuk service dan pajak), nanti aku transfer ya");
  });
});

describe("debtMessage", () => {
  it("shows both sides and the difference", () => {
    const text = debtMessage({
      person: "Rheza",
      net: 76_609,
      entries: [
        { at: new Date("2026-12-12T07:19:00Z"), note: "Bayarin Rheza makan", amount: 118_965 },
        { at: new Date("2026-12-12T07:58:00Z"), note: "Muyen Coffee", amount: -42_356 },
      ],
    });
    expect(plain(text).split("\n")).toEqual([
      "Halo Rheza, rincian utang-piutang kita:",
      "• 12 Des Bayarin Rheza makan: Rp 118.965",
      "• 12 Des Muyen Coffee (kamu yang bayar): −Rp 42.356",
      "Jadi totalnya *Rp 76.609* ya",
    ]);
  });
});
