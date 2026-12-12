import { formatRp } from "./format";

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

const heading = (place: string, date: string) => [place, date].filter(Boolean).join(", ");

// One person's part of a shared bill, plus everything still open when that is more than this bill
export function billMessage(o: { place: string; date: string; items: string[]; share: number; net: number; friendPaid: boolean }) {
  const lines = [heading(o.place, o.date), ...o.items.map((i) => `• ${i}`), `Total *${formatRp(o.share)}* (termasuk service & pajak)`];
  if (!o.friendPaid && o.net > o.share) lines.push(`Semua yang belum dibayar *${formatRp(o.net)}*`);
  return lines.join("\n");
}

// Everything open with one friend since it was last settled. Positive amounts are what they owe
export function debtMessage(o: { net: number; entries: { at: Date; note: string; amount: number }[] }) {
  const rows = o.entries.map((e) => `• ${day.format(e.at)} ${e.note}${e.amount < 0 ? " (kamu yang bayar)" : ""}: ${e.amount < 0 ? "−" : ""}${formatRp(Math.abs(e.amount))}`);
  const end = o.net > 0 ? `Total *${formatRp(o.net)}*` : o.net < 0 ? `Total aku ke kamu *${formatRp(-o.net)}*` : "Impas";
  return [...rows, end].join("\n");
}
