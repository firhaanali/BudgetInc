const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function formatRp(n: number) {
  return rupiah.format(Math.round(n));
}

const percentFmt = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" });
export const formatPercent = (rate: number) => percentFmt.format(rate);

// Averages and projections are estimates, so they show to the nearest hundred
export const formatRpApprox = (n: number) => formatRp(Math.round(n / 100) * 100);

const dateFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
});
const monthFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  month: "long",
  year: "numeric",
});

export const formatDate = (d: Date) => dateFmt.format(d);
export const formatMonth = (d: Date) => monthFmt.format(d);

export function toWibInput(d: Date) {
  return new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 16);
}

export function fromWibInput(v: string) {
  return new Date(`${v}:00+07:00`);
}

// The period ends just before the next payday at 02:00, so the previous day is shown
export function formatPeriod(p: { start: Date; end: Date }) {
  return `${formatDate(p.start)} – ${formatDate(new Date(p.end.getTime() - 3 * 3600_000))}`;
}
