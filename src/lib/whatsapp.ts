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

// One friend's part of a shared bill, plus everything they still owe when that is more than this bill
export function billMessage(o: { person: string; place: string; date: string; items: string[]; share: number; net: number; friendPaid: boolean }) {
  const where = [o.place, o.date].filter(Boolean).join(", ");
  if (o.friendPaid) {
    return [`Halo ${o.person}, bagianku di ${where}:`, ...o.items.map((i) => `• ${i}`), `Totalnya *${formatRp(o.share)}* (sudah termasuk service dan pajak), nanti aku transfer ya`].join("\n");
  }
  const lines = [`Halo ${o.person}, rincian patungan ${where}:`, ...o.items.map((i) => `• ${i}`), `Bagian kamu *${formatRp(o.share)}* (sudah termasuk service dan pajak)`];
  if (o.net > o.share) lines.push(`Total yang belum dibayar sekarang *${formatRp(o.net)}*`);
  return lines.join("\n");
}

// Everything open with one friend since it was last settled. Positive amounts are what they owe
export function debtMessage(o: { person: string; net: number; entries: { at: Date; note: string; amount: number }[] }) {
  const rows = o.entries.map((e) => `• ${day.format(e.at)} ${e.note}${e.amount < 0 ? " (kamu yang bayar)" : ""}: ${e.amount < 0 ? "−" : ""}${formatRp(Math.abs(e.amount))}`);
  const end =
    o.net > 0 ? `Jadi totalnya *${formatRp(o.net)}* ya` : o.net < 0 ? `Jadi utangku ke kamu *${formatRp(-o.net)}*, nanti aku transfer ya` : "Jadi kita impas";
  return [`Halo ${o.person}, rincian utang-piutang kita:`, ...rows, end].join("\n");
}
