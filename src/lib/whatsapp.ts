import { formatRp } from "./format";
import type { Breakdown } from "./split";

// Indonesian numbers in any common form become 62xxxxxxxxx, the form wa.me expects
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("0")) d = "62" + d.slice(1);
  else if (d.startsWith("8")) d = "62" + d;
  return /^62\d{8,13}$/.test(d) ? d : null;
}

export const waLink = (phone: string | null, text: string) =>
  `https://wa.me/${phone ?? ""}?text=${encodeURIComponent(text)}`;

const day = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" });

const heading = (title: string, date: string) => [title, date].filter(Boolean).join(", ");

// One person's part of a shared bill with the price of each item and their part of each fee,
// plus everything still open when that is more than this bill
export function billMessage(o: { title: string; date: string; breakdown: Breakdown; net: number; open: { note: string; amount: number }[]; friendPaid: boolean }) {
  const b = o.breakdown;
  const pct = (r: number | null) => (r === null ? "" : ` ${String(r).replace(".", ",")}%`);
  const lines = [
    heading(o.title, o.date),
    ...b.items.map((i) => `• ${i.name}: ${formatRp(i.amount)}`),
    ...(b.service ? [`Service${pct(b.serviceRate)}: ${formatRp(b.service)}`] : []),
    ...(b.tax ? [`Pajak${pct(b.taxRate)}: ${formatRp(b.tax)}`] : []),
    ...(b.discount ? [`Diskon: −${formatRp(b.discount)}`] : []),
    `Total *${formatRp(b.total)}*`,
  ];
  // Older debts are one line by what they were, like "Ngopi Rp 37.000 + Makan Rp 182.490 = Rp 219.490"
  if (!o.friendPaid && o.net > b.total && o.open.length > 1) {
    const places = o.open
      .map((e, i) => `${i ? (e.amount < 0 ? " − " : " + ") : e.amount < 0 ? "−" : ""}${labelOf(e.note)} ${formatRp(Math.abs(e.amount))}`)
      .join("");
    lines.push(`${places} = *${formatRp(o.net)}*`);
  }
  return lines.join("\n");
}

// Notes written from the user's side ("Bayarin Rheza makan") read oddly to the friend, so only what it was for stays
export function forFriend(note: string) {
  const what = note.replace(/^bayarin\s+\S+\s*/i, "").replace(/^dipinjam\s+\S+\s*/i, "Pinjam ").trim();
  return what ? what[0].toUpperCase() + what.slice(1) : "Patungan";
}

// What a debt was for, without the place, so "Ngopi di FNF" becomes "Ngopi"
export const labelOf = (note: string) => forFriend(note).replace(/\s+di\s+.*$/i, "") || "Patungan";

// Everything open with one friend since it was last settled. Positive amounts are what they owe
export function debtMessage(o: { net: number; entries: { at: Date; note: string; amount: number }[] }) {
  const rows = o.entries.map(
    (e) => `• ${day.format(e.at)} ${labelOf(e.note)}: ${e.amount < 0 ? "−" : ""}${formatRp(Math.abs(e.amount))}`,
  );
  const end = o.net > 0 ? `Total *${formatRp(o.net)}*` : o.net < 0 ? `Total aku ke kamu *${formatRp(-o.net)}*` : "Impas";
  return [...rows, end].join("\n");
}
