const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function formatRp(n: number) {
  return rupiah.format(Math.round(n));
}

const dateFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
});
const dateTimeFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const monthFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  month: "long",
  year: "numeric",
});

export const formatDate = (d: Date) => dateFmt.format(d);
export const formatDateTime = (d: Date) => dateTimeFmt.format(d);
export const formatMonth = (d: Date) => monthFmt.format(d);

/** Value for <input type="datetime-local"> in WIB. */
export function toWibInput(d: Date) {
  return new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 16);
}

/** Parse <input type="datetime-local"> value as WIB. */
export function fromWibInput(v: string) {
  return new Date(`${v}:00+07:00`);
}

/** "25 Nov – 24 Des": the period ends just before the next payday (02:00), so show the previous day. */
export function formatPeriod(p: { start: Date; end: Date }) {
  return `${formatDate(p.start)} – ${formatDate(new Date(p.end.getTime() - 3 * 3600_000))}`;
}
