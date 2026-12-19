import { isHoliday } from "./holidays";

// All calendar logic runs in WIB (UTC+7, no DST)
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type Period = { start: Date; end: Date };

export function wibParts(d: Date) {
  const w = new Date(d.getTime() + WIB_OFFSET_MS);
  return {
    year: w.getUTCFullYear(),
    month: w.getUTCMonth(),
    day: w.getUTCDate(),
    weekday: w.getUTCDay(),
    hour: w.getUTCHours(),
  };
}

// Month may overflow, so 12 is January of the next year
export function wibDate(year: number, month: number, day: number, hour = 0, minute = 0) {
  return new Date(Date.UTC(year, month, day, hour, minute) - WIB_OFFSET_MS);
}

export function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

const isDayOff = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6 || isHoliday(d.toISOString().slice(0, 10));

// Day past the month's end means its last day. shift says where payday moves on a day off
export type PayRule = { day: number; shift: "before" | "after" | "none" };
export const DEFAULT_PAY_RULE: PayRule = { day: 25, shift: "before" };

// Set from settings on every request by calendar.ts. One deployment serves one person
let payRule = DEFAULT_PAY_RULE;
export const setPayRule = (rule: PayRule) => {
  payRule = rule;
};

// A salary recorded this many days from the planned payday is that payday's salary, early or late
const SALARY_WINDOW_DAYS = 14;

// Days the real salary came in, set from the database by calendar.ts like the pay rule
let salaryDays: Date[] = [];
export const setSalaryDays = (days: Date[]) => {
  salaryDays = days;
};

// The recorded salary closest to a planned payday, or null when none came in near it
export function salaryFor(planned: Date, recorded: Date[]): Date | null {
  let best: Date | null = null;
  for (const at of recorded) {
    const gap = Math.abs(wibDay(at) - wibDay(planned));
    if (gap <= SALARY_WINDOW_DAYS && (!best || gap < Math.abs(wibDay(best) - wibDay(planned)))) best = at;
  }
  return best;
}

// A period starts on the day the real salary came in, or on the planned payday until it does
export function payday(year: number, month: number): Date {
  const planned = plannedPayday(year, month);
  const real = salaryFor(planned, salaryDays);
  return real ? startOfWibDay(real) : planned;
}

// Payday at 02:00 WIB, moved to the nearest working day before or after a day off
export function plannedPayday(year: number, month: number): Date {
  const first = new Date(Date.UTC(year, month, 1));
  const y = first.getUTCFullYear();
  const m = first.getUTCMonth();
  const d = new Date(Date.UTC(y, m, Math.min(payRule.day, daysInMonth(y, m))));
  const step = payRule.shift === "after" ? 1 : -1;
  if (payRule.shift !== "none") for (let i = 0; i < 10 && isDayOff(d); i++) d.setUTCDate(d.getUTCDate() + step);
  return wibDate(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 2);
}

// A period runs from one payday up to but not including the next
export function periodOf(at: Date): Period {
  const { year, month } = wibParts(at);
  // A moved payday can land in the neighbouring month, so start one month ahead and walk back
  let m = month + 1;
  while (payday(year, m) > at) m--;
  return { start: payday(year, m), end: payday(year, m + 1) };
}

export function shiftPeriod(p: Period, n: number): Period {
  let cur = p;
  const steps = Math.min(Math.abs(n), 240);
  for (let i = 0; i < steps; i++) {
    cur = n > 0 ? periodOf(cur.end) : periodOf(new Date(cur.start.getTime() - 1));
  }
  return cur;
}

export function daysBetween(a: Date, b: Date) {
  return (b.getTime() - a.getTime()) / DAY_MS;
}

export function monthKey(year: number, month: number) {
  const d = new Date(Date.UTC(year, month, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function startOfWibDay(d: Date) {
  const { year, month, day } = wibParts(d);
  return wibDate(year, month, day);
}

// Payday dates for marking calendars. Call after holidays are loaded
export function paydaysAround(now: Date, back = 13, forward = 2): string[] {
  const { year, month } = wibParts(now);
  const out: string[] = [];
  for (let i = -back; i <= forward; i++) {
    out.push(wibDateKey(payday(year, month + i)));
  }
  return out;
}

export const wibDateKey = (d: Date) => new Date(d.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);

// Day number in WIB, so day counts stay stable for the whole day
export const wibDay = (d: Date) => Math.floor((d.getTime() + WIB_OFFSET_MS) / DAY_MS);

// Days in a period, days started including today, and days left after today
export function periodDays(p: Period, now: Date) {
  const total = wibDay(p.end) - wibDay(p.start);
  const elapsed = Math.min(total, Math.max(1, wibDay(now) - wibDay(p.start) + 1));
  return { total, elapsed, remaining: total - elapsed };
}
