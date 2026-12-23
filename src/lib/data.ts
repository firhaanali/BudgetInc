import "server-only";
import { sql } from "./db";
import { INVESTMENT } from "./categories";
import { getAccountBalances } from "./accounts";
import { creditDueItems, creditTerms, getBills, type DueItem } from "./credit";
import { getRecurring, installmentProgress, nextDue, occurrences, syncScheduled, unpaid, type Recurring } from "./schedule";
import { periodOf, shiftPeriod, startOfWibDay, type Period, periodDays, wibDate, wibDay, wibParts } from "./time";
import { getSettings } from "./settings";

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

export { getSettings } from "./settings";

export async function getTransactions(p: Period): Promise<Tx[]> {
  return sql<Tx[]>`
    select id, type, amount, category, merchant, note, account, to_account, needs_review, source, occurred_at, recurring_id
    from transactions
    where occurred_at >= ${p.start} and occurred_at < ${p.end}
    order by occurred_at desc, id desc`;
}

export type TxFilter = { q?: string; category?: string; account?: string; type?: string };

// A null period searches all time
export async function searchTransactions(f: TxFilter, period: Period | null, limit = 300): Promise<Tx[]> {
  const like = f.q ? `%${f.q.replace(/[\\%_]/g, (c) => "\\" + c)}%` : null;
  return sql<Tx[]>`
    select id, type, amount, category, merchant, note, account, to_account, needs_review, source, occurred_at, recurring_id
    from transactions
    where true
      ${period ? sql`and occurred_at >= ${period.start} and occurred_at < ${period.end}` : sql``}
      ${like ? sql`and (note ilike ${like} or merchant ilike ${like} or category ilike ${like} or account ilike ${like} or to_account ilike ${like})` : sql``}
      ${f.category ? sql`and category = ${f.category}` : sql``}
      ${f.account ? sql`and (account = ${f.account} or to_account = ${f.account})` : sql``}
      ${f.type ? sql`and type = ${f.type}` : sql``}
    order by occurred_at desc, id desc
    limit ${limit}`;
}

export async function getTransaction(id: number): Promise<Tx | undefined> {
  const [t] = await sql<Tx[]>`
    select id, type, amount, category, merchant, note, account, to_account, needs_review, source, occurred_at, recurring_id
    from transactions where id = ${id}`;
  return t;
}

// Transfers between own accounts are ignored. Investments are kept apart from spending but still reduce what is left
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

// Recurring debits from cash accounts and credit bills due between from and to, by date
// A window that has started also holds overdue unpaid debits, since that money is still owed
function dueItems(recs: Recurring[], credit: Parameters<typeof creditDueItems>): DueItem[] {
  const [, , now, from, to] = credit;
  const items = recs.flatMap((r) =>
    (from <= now ? unpaid(r, to) : occurrences(r, from, to)).map((due) => ({ name: r.name, due: due < now ? now : due, amount: r.amount, account: r.account })),
  );
  return [...items, ...creditDueItems(...credit)].sort((a, b) => a.due.getTime() - b.due.getTime());
}
const sum = (items: DueItem[]) => items.reduce((s, i) => s + i.amount, 0);

// Periods before tracking started are incomplete
async function trackingSince(): Promise<Date | null> {
  const [row] = await sql<{ since: Date | null }[]>`
    select min(created_at) as since from transactions where source in ('manual', 'ai', 'email')`;
  return row?.since ?? null;
}

// Average variable spending of up to 3 fully tracked past periods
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

// Bills, installments and big purchases happen once a period. Only small everyday spending scales with days
const ONE_OFF_CATEGORIES = new Set(["Cicilan", "Tagihan", "Tempat Tinggal", "Langganan", "Transfer Keluar"]);
const ONE_OFF_MIN_AMOUNT = 250_000;
const isEveryday = (t: Tx) =>
  t.type === "expense" &&
  t.source !== "recurring" &&
  t.category !== INVESTMENT &&
  !ONE_OFF_CATEGORIES.has(t.category) &&
  t.amount < ONE_OFF_MIN_AMOUNT;

// Days of everyday spending behind the daily pace, so a period that just started does not swing it
const PACE_DAYS = 28;

// Everyday spending per day over the last four weeks, or since the first entry when tracking is newer
async function everydayPace(now: Date): Promise<number> {
  const [{ first }] = await sql<{ first: Date | null }[]>`
    select min(occurred_at) as first from transactions where source in ('manual', 'ai', 'email')`;
  const { year, month, day } = wibParts(now);
  let start = wibDate(year, month, day - (PACE_DAYS - 1));
  if (first && first > start) start = startOfWibDay(first);
  const txs = await getTransactions({ start, end: now });
  const days = wibDay(now) - wibDay(start) + 1;
  return txs.filter(isEveryday).reduce((s, x) => s + x.amount, 0) / days;
}

export async function getDashboard(now = new Date()) {
  await syncScheduled(now);
  const period = periodOf(now);
  const [txs, allRecs, settings, accounts] = await Promise.all([
    getTransactions(period),
    getRecurring(true),
    getSettings(),
    getAccountBalances(),
  ]);
  // Debits charged to a credit account cost cash only when that bill is due
  const terms = creditTerms(accounts);
  const recs = allRecs.filter((r) => !terms.has(r.account));
  const creditRecs = allRecs.filter((r) => terms.has(r.account)).map((r) => ({ r, terms: terms.get(r.account)! }));
  const bills = await getBills(accounts);
  const t = totals(txs);

  const { total: totalDays, elapsed: elapsedDays, remaining: remainingDays } = periodDays(period, now);
  const dailyPace = await everydayPace(now);
  const dueNow = dueItems(recs, [bills, creditRecs, now, now, period.end]);
  const fixedRemaining = sum(dueNow);
  const balance = t.income - t.expense - t.invested;

  const next = shiftPeriod(period, 1);
  const dueNext = dueItems(recs, [bills, creditRecs, now, next.start, next.end]);
  const fixedNext = sum(dueNext);
  const avgVariable = await averageVariable(period);
  // Without full past periods only everyday spending is projected. Repeating monthly costs belong in recurring debits
  const variableNext = avgVariable ?? dailyPace * periodDays(next, next.start).total;
  const savingsNext = settings.salary_amount - fixedNext - variableNext;

  return {
    period,
    ...t,
    balance,
    dailyPace,
    remainingDays,
    elapsedDays,
    progress: Math.min(1, (now.getTime() - period.start.getTime()) / (period.end.getTime() - period.start.getTime())),
    totalDays,
    fixedRemaining,
    dueNow,
    bills,
    accounts,
    next: { period: next, due: dueNext, days: periodDays(next, next.start).total, salary: settings.salary_amount, savings: savingsNext, fixed: fixedNext, variable: variableNext, fromHistory: avgVariable !== null },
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
  return recs.map((r) => ({ r, next: r.active ? nextDue(r, now) : null, progress: installmentProgress(r) }));
}
