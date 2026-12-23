import "server-only";
import { sql } from "./db";
import { getDashboard } from "./data";
import { getSettings } from "./settings";
import { shiftPeriod, type Period } from "./time";
import type { DueItem } from "./credit";

export type WishItem = { id: number; name: string; price: number; need: boolean };

export type Verdict =
  | { kind: "now" }
  | { kind: "wait"; periods: number; date: Date }
  | { kind: "no" };

const CUSHION_RATE = 0.1;
const BIG_WANT_RATE = 0.3;

// Items are funded in order, needs first then cheapest, so two items that each fit alone are not both marked affordable
export async function getWishlist(now = new Date()) {
  const [d, items, settings] = await Promise.all([
    getDashboard(now),
    sql<WishItem[]>`select id, name, price, need from wishlist where bought_at is null order by need desc, price, id`,
    getSettings(),
  ]);

  // Credit debt is not subtracted here because its bills are already in fixedRemaining
  const known = d.accounts.filter((b) => b.kind === "cash" && b.balance !== null);
  const money = known.length ? known.reduce((s, b) => s + b.balance!, 0) : d.balance;
  const cushion = Math.round(d.next.salary * CUSHION_RATE);
  // Same projection as the dashboard, but starting from real account balances once they are entered
  const projectedEnd = Math.round(money - d.fixedRemaining - d.dailyPace * d.remainingDays);
  const spendable = projectedEnd - cushion;
  const surplus = d.hasSalary ? d.next.savings : 0;

  const payroll = salaryAccountPlan(known, d.dueNow, settings.salary_account);
  const verdicts = allocate(items, spendable, surplus, d.period);
  const list = items.map((item, i) => {
    const verdict = verdicts[i];
    const bigWant = !item.need && d.next.salary > 0 && item.price > d.next.salary * BIG_WANT_RATE;
    return { ...item, verdict, bigWant };
  });

  return {
    spendable,
    usesBalances: known.length > 0,
    cushion,
    nextPayday: d.period.end,
    projectedEnd,
    nextSavings: d.next.savings,
    hasSalary: d.hasSalary,
    period: d.period,
    // Parts of the calculation, shown on the plan page so every number can be checked
    breakdown: {
      fixedRemaining: d.fixedRemaining,
      dueNow: d.dueNow,
      dueNext: d.next.due,
      nextPeriod: d.next.period,
      nextDays: d.next.days,
      elapsedDays: d.elapsedDays,
      dailyPace: d.dailyPace,
      remainingDays: d.remainingDays,
      salary: d.next.salary,
      fixedNext: d.next.fixed,
      variableNext: d.next.variable,
      variableFromHistory: d.next.fromHistory,
    },
    money,
    payroll,
    accounts: known.map((a) => ({ name: a.name, balance: a.balance! })),
    cashAccounts: d.accounts.filter((a) => a.kind === "cash").map((a) => a.name),
    bills: d.bills,
    items: list,
  };
}

// Each item is affordable now only if it fits together with everything above it,
// otherwise it waits for enough periods of surplus
export function allocate(items: { price: number }[], spendable: number, surplus: number, period: Period): Verdict[] {
  let committed = 0;
  return items.map((item) => {
    committed += item.price;
    if (committed <= spendable) return { kind: "now" };
    if (surplus > 0) {
      const periods = Math.max(1, Math.ceil((committed - spendable) / surplus));
      return { kind: "wait", periods, date: shiftPeriod(period, periods).start };
    }
    return { kind: "no" };
  });
}

// Bills before payday are paid from the salary account, so it has to keep them until each due date.
// keep is what must stay in the account up to that bill, free is what can be spent from it now
export function salaryAccountPlan(accounts: { name: string; balance: number | null }[], due: DueItem[], salaryAccount: string) {
  const acc = accounts.find((a) => a.name === salaryAccount);
  if (!acc || acc.balance === null) return null;
  const bills = due.filter((b) => !b.account || b.account === salaryAccount);
  const total = bills.reduce((s, b) => s + b.amount, 0);
  let left = total;
  return {
    name: acc.name,
    balance: acc.balance,
    bills: bills.map((b) => {
      const keep = left;
      left -= b.amount;
      return { ...b, keep };
    }),
    free: acc.balance - total,
  };
}
