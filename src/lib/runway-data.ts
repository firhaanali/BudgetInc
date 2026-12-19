import "server-only";
import { getDashboard } from "./data";
import { getRecordedSalaries, getRecurring, salaryCovered, unpaid } from "./schedule";
import { creditTerms, dueDateFor } from "./credit";
import { paydaysAfter, simulate, type MoneyEvent } from "./runway";
import { wibDay } from "./time";

const HORIZON_DAYS = 180;

// How long current money lasts, with the coming salary and without any income
export async function getRunway(now = new Date()) {
  const [d, recs, recorded] = await Promise.all([getDashboard(now), getRecurring(true), getRecordedSalaries()]);
  const cash = d.accounts.filter((a) => a.kind === "cash" && a.balance !== null);
  if (cash.length === 0) return null;
  const money = cash.reduce((s, a) => s + a.balance!, 0);
  const horizon = new Date(now.getTime() + HORIZON_DAYS * 24 * 3600_000);
  const terms = creditTerms(d.accounts);

  const debits: MoneyEvent[] = [];
  for (const r of recs) {
    const t = terms.get(r.account);
    // Overdue unpaid debits land on today
    for (const at of unpaid(r, horizon)) {
      debits.push({ at: t ? dueDateFor(at, t) : at, amount: -r.amount });
    }
  }
  for (const b of d.bills) debits.push({ at: b.due, amount: -b.amount });

  // A salary that already came in early is part of the money now
  const paydays = paydaysAfter(now, HORIZON_DAYS).filter((at) => !salaryCovered(at, recorded));
  const salary = d.hasSalary ? paydays.map((at) => ({ at, amount: d.next.salary })) : [];
  const payday = paydays[0] ?? d.period.end;
  const base = { now, money, dailyPace: d.dailyPace, payday, horizonDays: HORIZON_DAYS };

  const withSalary = simulate({ ...base, events: [...debits, ...salary] });

  // The daily spending that would leave exactly zero on the day before payday
  const paydayDay = wibDay(payday);
  const spendDays = Math.max(1, paydayDay - wibDay(now) - 1);
  const dueBeforePayday = debits.filter((e) => wibDay(e.at) < paydayDay).reduce((s, e) => s + e.amount, 0);
  const safeDaily = Math.max(0, Math.floor((money + dueBeforePayday) / spendDays / 1000) * 1000);
  const noIncome = simulate({ ...base, events: debits });
  return {
    money,
    dailyPace: d.dailyPace,
    payday,
    safeDaily,
    reachesPayday: !withSalary.emptyOn || withSalary.emptyOn >= payday,
    leftAtPayday: withSalary.leftAtPayday,
    emptyWithSalary: withSalary.emptyOn,
    emptyWithoutIncome: noIncome.emptyOn,
    daysWithoutIncome: noIncome.emptyOn ? wibDay(noIncome.emptyOn) - wibDay(now) : null,
    daysShortOfPayday: withSalary.emptyOn && withSalary.emptyOn < payday ? wibDay(payday) - wibDay(withSalary.emptyOn) : 0,
  };
}
