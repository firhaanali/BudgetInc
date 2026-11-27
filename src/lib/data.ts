import "server-only";
import { sql } from "./db";
import { getRecurring, installmentProgress, nextDue, occurrences, syncScheduled, type Recurring } from "./schedule";
import { daysBetween, periodOf, shiftPeriod, type Period } from "./time";

export type Tx = {
  id: number;
  type: "expense" | "income";
  amount: number;
  category: string;
  merchant: string | null;
  note: string | null;
  source: "manual" | "ai" | "email" | "recurring" | "salary";
  occurred_at: Date;
  recurring_id: number | null;
};

export async function getSettings() {
  const [s] = await sql<{ salary_amount: number; salary_since: Date | null }[]>`
    select salary_amount, salary_since from settings where id = 1`;
  return s ?? { salary_amount: 0, salary_since: null };
}

export async function getTransactions(p: Period): Promise<Tx[]> {
  return sql<Tx[]>`
    select id, type, amount, category, merchant, note, source, occurred_at, recurring_id
    from transactions
    where occurred_at >= ${p.start} and occurred_at < ${p.end}
    order by occurred_at desc, id desc`;
}

export async function getTransaction(id: number): Promise<Tx | undefined> {
  const [t] = await sql<Tx[]>`
    select id, type, amount, category, merchant, note, source, occurred_at, recurring_id
    from transactions where id = ${id}`;
  return t;
}

/** Spending not coming from scheduled debits — the part that varies day to day. */
const isVariableExpense = (t: Tx) => t.type === "expense" && t.source !== "recurring";

function totals(txs: Tx[]) {
  let income = 0;
  let expense = 0;
  let variable = 0;
  const byCategory = new Map<string, number>();
  for (const t of txs) {
    if (t.type === "income") {
      income += t.amount;
      continue;
    }
    expense += t.amount;
    if (isVariableExpense(t)) variable += t.amount;
    byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amount);
  }
  const categories = [...byCategory.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  return { income, expense, variable, categories };
}

const fixedDue = (recs: Recurring[], from: Date, to: Date) =>
  recs.reduce((sum, r) => sum + occurrences(r, from, to).length * r.amount, 0);

/** When manual/AI/email tracking started; periods before this are incomplete. */
async function trackingSince(): Promise<Date | null> {
  const [row] = await sql<{ since: Date | null }[]>`
    select min(created_at) as since from transactions where source in ('manual', 'ai', 'email')`;
  return row?.since ?? null;
}

/** Average variable spending of up to 3 fully tracked past periods. */
async function averageVariable(current: Period): Promise<number | null> {
  const since = await trackingSince();
  if (!since) return null;
  const values: number[] = [];
  let p = shiftPeriod(current, -1);
  for (let i = 0; i < 3 && p.start >= since; i++) {
    values.push(totals(await getTransactions(p)).variable);
    p = shiftPeriod(p, -1);
  }
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export async function getDashboard(now = new Date()) {
  await syncScheduled(now);
  const period = periodOf(now);
  const [txs, recs, settings] = await Promise.all([getTransactions(period), getRecurring(true), getSettings()]);
  const t = totals(txs);

  const totalDays = daysBetween(period.start, period.end);
  const elapsedDays = Math.max(1, daysBetween(period.start, now));
  const remainingDays = Math.max(0, totalDays - elapsedDays);
  const dailyPace = t.variable / elapsedDays;
  const fixedRemaining = fixedDue(recs, now, period.end);
  const balance = t.income - t.expense;
  const projectedEnd = balance - fixedRemaining - dailyPace * remainingDays;

  const next = shiftPeriod(period, 1);
  const fixedNext = fixedDue(recs, next.start, next.end);
  const avgVariable = await averageVariable(period);
  const variableNext = avgVariable ?? dailyPace * daysBetween(next.start, next.end);
  const savingsNext = settings.salary_amount - fixedNext - variableNext;

  const upcoming = recs
    .map((r) => ({ r, due: nextDue(r, now) }))
    .filter((x): x is { r: Recurring; due: Date } => x.due !== null && daysBetween(now, x.due) <= 14)
    .sort((a, b) => a.due.getTime() - b.due.getTime());

  return {
    period,
    ...t,
    balance,
    dailyPace,
    remainingDays,
    fixedRemaining,
    projectedEnd,
    next: {
      period: next,
      salary: settings.salary_amount,
      fixed: fixedNext,
      variable: variableNext,
      variableFromHistory: avgVariable !== null,
      savings: savingsNext,
    },
    upcoming,
    recent: txs.slice(0, 8),
    hasSalary: settings.salary_amount > 0,
  };
}

export async function getInsights(now = new Date(), count = 6) {
  await syncScheduled(now);
  const current = periodOf(now);
  const periods: { period: Period; income: number; expense: number; variable: number; categories: { name: string; amount: number }[] }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const p = shiftPeriod(current, -i);
    periods.push({ period: p, ...totals(await getTransactions(p)) });
  }

  const recs = await getRecurring(true);
  const installments = recs
    .filter((r) => r.kind === "installment" && r.end_month)
    .map((r) => ({ r, progress: installmentProgress(r, now)! }));

  return { periods, installments, current };
}

export async function getRecurringOverview(now = new Date()) {
  const recs = await getRecurring();
  return recs.map((r) => ({ r, next: r.active ? nextDue(r, now) : null, progress: installmentProgress(r, now) }));
}
