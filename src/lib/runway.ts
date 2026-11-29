import { periodOf, wibDay } from "./time";

export type MoneyEvent = { at: Date; amount: number };

export type RunwayResult = {
  /** First day the balance drops below zero, or null if it never does within the horizon. */
  emptyOn: Date | null;
  /** Balance at the end of the day before the next payday. */
  leftAtPayday: number;
};

const DAY = 24 * 3600_000;

/**
 * Walks forward day by day from `now`: everyday spending each day after today, plus dated events
 * (negative for debits and bills, positive for salary), and reports when the money runs out.
 */
export function simulate(opts: {
  now: Date;
  money: number;
  dailyPace: number;
  events: MoneyEvent[];
  payday: Date;
  horizonDays: number;
}): RunwayResult {
  const { now, dailyPace, payday, horizonDays } = opts;
  const today = wibDay(now);
  const byDay = new Map<number, number>();
  for (const e of opts.events) {
    // Events earlier today that have not been recorded yet still count, but nothing before today.
    const d = Math.max(today, wibDay(e.at));
    byDay.set(d, (byDay.get(d) ?? 0) + e.amount);
  }

  let money = opts.money;
  let leftAtPayday = money;
  let emptyOn: Date | null = null;
  const paydayDay = wibDay(payday);
  for (let d = today; d <= today + horizonDays; d++) {
    if (d > today) money -= dailyPace;
    money += byDay.get(d) ?? 0;
    // What is left at the end of the last day before salary arrives.
    if (d < paydayDay) leftAtPayday = money;
    if (money < 0 && !emptyOn) emptyOn = new Date(now.getTime() + (d - today) * DAY);
  }
  return { emptyOn, leftAtPayday: Math.round(leftAtPayday) };
}

/** All paydays after `now` within the horizon. */
export function paydaysAfter(now: Date, horizonDays: number): Date[] {
  const out: Date[] = [];
  const end = now.getTime() + horizonDays * DAY;
  for (let p = periodOf(now).end; p.getTime() <= end; p = periodOf(p).end) out.push(p);
  return out;
}
