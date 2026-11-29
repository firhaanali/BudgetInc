import "server-only";
import { sql } from "./db";
import { INVESTMENT } from "./categories";
import { getRecurring, installmentProgress, nextDue, occurrences, syncScheduled, type Recurring } from "./schedule";
import { daysBetween, periodOf, shiftPeriod, type Period } from "./time";

export type Tx = {
  id: number;
  type: "expense" | "income" | "transfer";
  amount: number;
  category: string;
  merchant: string | null;
  note: string | null;
  account: string | null;
  to_account: string | null;
  needs_review: boolean;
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
    select id, type, amount, category, merchant, note, account, to_account, needs_review, source, occurred_at, recurring_id
    from transactions
    where occurred_at >= ${p.start} and occurred_at < ${p.end}
    order by occurred_at desc, id desc`;
}

export async function getTransaction(id: number): Promise<Tx | undefined> {
  const [t] = await sql<Tx[]>`
    select id, type, amount, category, merchant, note, account, to_account, needs_review, source, occurred_at, recurring_id
    from transactions where id = ${id}`;
  return t;
}

/**
 * Transfers between own accounts are ignored. Investments are kept apart from spending
 * but still reduce what is left to spend.
 */
export function totals(txs: Tx[]) {
  let income = 0;
  let expense = 0;
  let invested = 0;
  let variable = 0;
  const byCategory = new Map<string, number>();
  for (const t of txs) {
    if (t.type === "transfer") continue;
    if (t.type === "income") {
      income += t.amount;
      continue;
    }
    if (t.category === INVESTMENT) {
      invested += t.amount;
      continue;
    }
    expense += t.amount;
    if (t.source !== "recurring") variable += t.amount;
    byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amount);
  }
  const categories = [...byCategory.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  return { income, expense, invested, variable, categories };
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

// Bills, installments and big purchases happen once a period; only small everyday spending scales with days.
const ONE_OFF_CATEGORIES = new Set(["Cicilan", "Tagihan", "Tempat Tinggal", "Langganan", "Transfer Keluar"]);
const ONE_OFF_MIN_AMOUNT = 250_000;
const isEveryday = (t: Tx) =>
  t.type === "expense" &&
  t.source !== "recurring" &&
  t.category !== INVESTMENT &&
  !ONE_OFF_CATEGORIES.has(t.category) &&
  t.amount < ONE_OFF_MIN_AMOUNT;

export async function getDashboard(now = new Date()) {
  await syncScheduled(now);
  const period = periodOf(now);
  const [txs, recs, settings] = await Promise.all([getTransactions(period), getRecurring(true), getSettings()]);
  const t = totals(txs);

  const totalDays = daysBetween(period.start, period.end);
  const elapsedDays = Math.max(1, daysBetween(period.start, now));
  const remainingDays = Math.max(0, totalDays - elapsedDays);
  const everyday = txs.filter(isEveryday).reduce((s, x) => s + x.amount, 0);
  const oneOff = t.variable - everyday;
  const dailyPace = everyday / elapsedDays;
  const fixedRemaining = fixedDue(recs, now, period.end);
  const balance = t.income - t.expense - t.invested;
  const projectedEnd = balance - fixedRemaining - dailyPace * remainingDays;

  const next = shiftPeriod(period, 1);
  const fixedNext = fixedDue(recs, next.start, next.end);
  const avgVariable = await averageVariable(period);
  // Without full past periods, assume this period's one-off spending repeats next period.
  const variableNext = avgVariable ?? dailyPace * daysBetween(next.start, next.end) + oneOff;
  const savingsNext = settings.salary_amount - fixedNext - variableNext;

  // Category totals for the last 6 periods, oldest first, for the trend chart (one query).
  const first = shiftPeriod(period, -5);
  const history = await getTransactions({ start: first.start, end: period.start });
  const trend = [];
  for (let p = first; p.start < period.start; p = shiftPeriod(p, 1)) {
    const inPeriod = history.filter((x) => x.occurred_at >= p.start && x.occurred_at < p.end);
    trend.push({ start: p.start, categories: totals(inPeriod).categories });
  }
  trend.push({ start: period.start, categories: t.categories });

  return {
    period,
    ...t,
    balance,
    dailyPace,
    remainingDays,
    elapsedDays,
    totalDays,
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
    trend,
    recent: txs.slice(0, 5),
    hasSalary: settings.salary_amount > 0,
  };
}

export async function getNeedsReview(): Promise<Tx[]> {
  return sql<Tx[]>`
    select id, type, amount, category, merchant, note, account, to_account, needs_review, source, occurred_at, recurring_id
    from transactions where needs_review
    order by occurred_at desc, id desc
    limit 20`;
}

export async function getRecurringOverview(now = new Date()) {
  const recs = await getRecurring();
  return recs.map((r) => ({ r, next: r.active ? nextDue(r, now) : null, progress: installmentProgress(r, now) }));
}
