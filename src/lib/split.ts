import { formatRp } from "./format";

export const ME = "me";

export const label = (p: string) => (p === ME ? "Saya" : p);

// One portion on the bill. people share its price evenly
export type SplitLine = { name: string; price: number; people: string[] };
export type Extras = { service: number; tax: number; discount: number };

// Splits a bill by what each person ordered. Service, tax and discount follow each share of the subtotal,
// and the rupiah left by rounding goes to the largest remainders so the shares always add up to the total
export function splitBill(lines: SplitLine[], { service, tax, discount }: Extras) {
  const subtotal = lines.reduce((s, l) => s + l.price, 0);
  const total = Math.max(0, subtotal + service + tax - discount);
  const own = new Map<string, number>();
  for (const l of lines) {
    for (const p of l.people) own.set(p, (own.get(p) ?? 0) + l.price / l.people.length);
  }
  const raw = [...own].map(([person, part]) => ({ person, exact: subtotal ? (part * total) / subtotal : 0 }));
  const shares = new Map(raw.map((r) => [r.person, Math.floor(r.exact)]));
  let left = total - [...shares.values()].reduce((s, v) => s + v, 0);
  for (const r of [...raw].sort((a, b) => (b.exact % 1) - (a.exact % 1))) {
    if (left <= 0) break;
    shares.set(r.person, shares.get(r.person)! + 1);
    left--;
  }
  return { subtotal, total, shares };
}

// A receipt line with a quantity becomes one line per portion, so each can go to a different person
export function toPortions(items: { name: string; qty: number; price: number }[]): SplitLine[] {
  return items.flatMap((it) =>
    Array.from({ length: it.qty }, (_, i) => ({
      name: it.qty > 1 ? `${it.name} (${i + 1}/${it.qty})` : it.name,
      price: it.price,
      people: [ME],
    })),
  );
}

const itemName = (l: SplitLine) => l.name.replace(/ \(\d+\/\d+\)$/, "") + (l.people.length > 1 ? ` (bagi ${l.people.length})` : "");

// What one person ordered, by name without the portion count, marking portions they shared
export const itemsOf = (lines: SplitLine[], person: string) => lines.filter((l) => l.people.includes(person)).map(itemName);

// A fee as a percentage when it is a round one like 5 or 10, tried on the bases restaurants use
function feeRate(fee: number, bases: number[]) {
  for (const base of bases) {
    if (!fee || base <= 0) continue;
    const r = Math.round(((fee / base) * 100) * 2) / 2;
    if (Math.abs((fee / base) * 100 - r) < 0.05) return r;
  }
  return null;
}

export type Breakdown = {
  items: { name: string; amount: number }[];
  service: number;
  tax: number;
  discount: number;
  serviceRate: number | null;
  taxRate: number | null;
  total: number;
};

// One person's lines and their part of each fee, rounded so everything adds up to their share
export function breakdownOf(lines: SplitLine[], extras: Extras, person: string, share: number): Breakdown {
  const subtotal = lines.reduce((s, l) => s + l.price, 0);
  const mine = lines.filter((l) => l.people.includes(person));
  const items = mine.map((l) => ({ name: itemName(l), amount: Math.round(l.price / l.people.length) }));
  const own = mine.reduce((s, l) => s + l.price / l.people.length, 0);
  const part = (v: number) => (subtotal ? Math.round((v * own) / subtotal) : 0);
  const b = { service: part(extras.service), tax: part(extras.tax), discount: part(extras.discount) };
  const diff = share - (items.reduce((s, i) => s + i.amount, 0) + b.service + b.tax - b.discount);
  if (b.tax) b.tax += diff;
  else if (b.service) b.service += diff;
  else if (items.length) items[items.length - 1].amount += diff;
  return {
    items,
    ...b,
    serviceRate: feeRate(extras.service, [subtotal]),
    taxRate: feeRate(extras.tax, [subtotal + extras.service - extras.discount, subtotal + extras.service, subtotal]),
    total: share,
  };
}

// The message friends get on WhatsApp: who ordered what and how much each pays
export function shareText(o: { title: string; date: string; lines: SplitLine[]; shares: Map<string, number>; total: number; payer: string }) {
  // Friends first, since the message is for them
  const rows = [...o.shares].sort(([a], [b]) => Number(a === ME) - Number(b === ME)).map(([p, v]) => {
    return `• ${label(p)}: ${itemsOf(o.lines, p).join(", ")} = *${formatRp(v)}*`;
  });
  const paid = o.payer === ME ? "" : `, dibayar ${o.payer}`;
  return [[o.title, o.date].filter(Boolean).join(", "), ...rows, `Total ${formatRp(o.total)} (termasuk service & pajak${paid})`].join("\n");
}
