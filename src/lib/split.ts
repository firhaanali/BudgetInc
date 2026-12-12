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

// What one person ordered, by name without the portion count, marking portions they shared
export const itemsOf = (lines: SplitLine[], person: string) =>
  lines
    .filter((l) => l.people.includes(person))
    .map((l) => l.name.replace(/ \(\d+\/\d+\)$/, "") + (l.people.length > 1 ? ` (bagi ${l.people.length})` : ""));

// The message friends get on WhatsApp: who ordered what and how much each pays
export function shareText(o: { place: string; date: string; lines: SplitLine[]; shares: Map<string, number>; total: number; payer: string }) {
  // Friends first, since the message is for them
  const rows = [...o.shares].sort(([a], [b]) => Number(a === ME) - Number(b === ME)).map(([p, v]) => {
    return `• ${label(p)}: ${itemsOf(o.lines, p).join(", ")} = *${formatRp(v)}*`;
  });
  const paid = o.payer === ME ? "Sudah saya bayar dulu ya" : `Dibayar ${o.payer} dulu`;
  return [`Patungan ${o.place ? `${o.place}, ` : ""}${o.date}`, ...rows, `Total ${formatRp(o.total)}, sudah termasuk service dan pajak. ${paid}`].join("\n");
}
