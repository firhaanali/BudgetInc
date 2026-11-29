import "server-only";
import { getDashboard } from "./data";
import { getRecurring, occurrences } from "./schedule";
import { dueDateFor } from "./credit";
import { paydaysAfter, simulate, type MoneyEvent } from "./runway";
import { wibDay } from "./time";

const HORIZON_DAYS = 180;

/**
 * How long current money lasts: with the coming salary (does it reach payday?) and without any income
 * (how many days until it runs out). Uses real balances, scheduled debits, credit bills and the everyday pace.
 */
export async function getRunway(now = new Date()) {
  const [d, recs] = await Promise.all([getDashboard(now), getRecurring(true)]);
  const cash = d.accounts.filter((a) => a.kind === "cash" && a.balance !== null);
  if (cash.length === 0) return null;
  const money = cash.reduce((s, a) => s + a.balance!, 0);
  const horizon = new Date(now.getTime() + HORIZON_DAYS * 24 * 3600_000);
  const dueDays = new Map(d.accounts.filter((a) => a.kind === "credit" && a.due_day).map((a) => [a.name, a.due_day!]));

  const debits: MoneyEvent[] = [];
  for (const r of recs) {
    const dueDay = dueDays.get(r.account);
    for (const at of occurrences(r, now, horizon)) {
      debits.push({ at: dueDay ? dueDateFor(at, dueDay) : at, amount: -r.amount });
    }
  }
  for (const b of d.bills) debits.push({ at: b.due, amount: -b.amount });

  const paydays = paydaysAfter(now, HORIZON_DAYS);
  const salary = d.hasSalary ? paydays.map((at) => ({ at, amount: d.next.salary })) : [];
  const base = { now, money, dailyPace: d.dailyPace, payday: d.period.end, horizonDays: HORIZON_DAYS };

  const withSalary = simulate({ ...base, events: [...debits, ...salary] });

  // The daily spending that would leave exactly zero on the day before payday.
  const paydayDay = wibDay(d.period.end);
  const spendDays = Math.max(1, paydayDay - wibDay(now) - 1);
  const dueBeforePayday = debits.filter((e) => wibDay(e.at) < paydayDay).reduce((s, e) => s + e.amount, 0);
  const safeDaily = Math.max(0, Math.floor((money + dueBeforePayday) / spendDays / 1000) * 1000);
  const noIncome = simulate({ ...base, events: debits });
  return {
    money,
    dailyPace: d.dailyPace,
    payday: d.period.end,
    safeDaily,
    reachesPayday: !withSalary.emptyOn || withSalary.emptyOn >= d.period.end,
    leftAtPayday: withSalary.leftAtPayday,
    emptyWithSalary: withSalary.emptyOn,
    emptyWithoutIncome: noIncome.emptyOn,
    daysWithoutIncome: noIncome.emptyOn ? wibDay(noIncome.emptyOn) - wibDay(now) : null,
    daysShortOfPayday: withSalary.emptyOn && withSalary.emptyOn < d.period.end ? wibDay(d.period.end) - wibDay(withSalary.emptyOn) : 0,
  };
}
