import "server-only";
import { sql } from "./db";
import { getSettings } from "./settings";
import { daysInMonth, monthKey, plannedPayday, salaryFor, startOfWibDay, wibDate, wibParts } from "./time";

export type Recurring = {
  id: number;
  name: string;
  kind: "installment" | "subscription" | "bill";
  amount: number;
  category: string;
  day_of_month: number;
  start_month: string; // YYYY-MM-DD
  end_month: string | null;
  active: boolean;
  account: string;
  track_from: Date;
  // Charged without the user doing anything, like a card subscription. Others wait for the real payment
  autopay: boolean;
  // Months already settled, as YYYY-MM
  paid: string[];
};

export async function getRecurring(onlyActive = false): Promise<Recurring[]> {
  return sql<Recurring[]>`
    select r.id, r.name, r.kind, r.amount, r.category, r.day_of_month,
           r.start_month::text as start_month, r.end_month::text as end_month, r.active, r.account, r.track_from, r.autopay,
           array(select to_char(t.recurring_month, 'YYYY-MM') from transactions t
                 where t.recurring_id = r.id and t.recurring_month is not null) as paid
    from recurring r
    ${onlyActive ? sql`where r.active` : sql``}
    order by r.active desc, r.day_of_month, r.id`;
}

const ym = (s: string) => s.slice(0, 7);

function dueDate(r: Recurring, year: number, month: number) {
  return wibDate(year, month, Math.min(r.day_of_month, daysInMonth(year, month)), 7);
}

function inSchedule(r: Recurring, year: number, month: number) {
  const key = monthKey(year, month);
  return key >= ym(r.start_month) && (!r.end_month || key <= ym(r.end_month));
}

// Unpaid due dates from from up to but not including to
export function occurrences(r: Recurring, from: Date, to: Date): Date[] {
  const out: Date[] = [];
  const f = wibParts(from);
  const t = wibParts(to);
  for (let i = 0; ; i++) {
    const y = f.year + Math.floor((f.month + i) / 12);
    const m = (f.month + i) % 12;
    if (y > t.year || (y === t.year && m > t.month)) break;
    if (!inSchedule(r, y, m) || r.paid.includes(monthKey(y, m))) continue;
    const due = dueDate(r, y, m);
    if (due >= from && due < to) out.push(due);
  }
  return out;
}

// Unpaid due dates before to, including overdue ones since tracking started
export const unpaid = (r: Recurring, to: Date) => occurrences(r, startOfWibDay(r.track_from), to);

// Total payments and how many are still unpaid
export function installmentProgress(r: Recurring) {
  if (!r.end_month) return null;
  const [sy, sm] = r.start_month.split("-").map(Number);
  const [ey, em] = r.end_month.split("-").map(Number);
  const total = (ey - sy) * 12 + (em - sm) + 1;
  // em is 1-based, so wibDate(ey, em, 1) is the first day after end_month
  const remaining = unpaid(r, wibDate(ey, em, 1)).length;
  return { total, remaining, paid: total - remaining, remainingAmount: remaining * r.amount };
}

export function nextDue(r: Recurring, now: Date): Date | null {
  const { year, month } = wibParts(now);
  return unpaid(r, wibDate(year, month + 13, 1))[0] ?? null;
}

// The due date a payment settles: the first unpaid one from the month before the payment to the month after
export function settles(r: Recurring, paidAt: Date): Date | null {
  const { year, month } = wibParts(paidAt);
  const monthBefore = wibDate(year, month - 1, 1);
  const tracked = startOfWibDay(r.track_from);
  return occurrences(r, monthBefore > tracked ? monthBefore : tracked, wibDate(year, month + 2, 1))[0] ?? null;
}

// Where a bill payment lands when the payee or note does not name what it was for
const LOOSE_CATEGORIES = new Set(["Cicilan", "Tagihan", "Transfer Keluar", "Lainnya"]);

type Payment = { amount: number; category: string; occurred_at: Date };

// Paying through an app or another bank can add an admin fee on top of the bill
const MAX_ADMIN_FEE = 5_000;

// The recurring item and due date a payment settles. Without a choice only bills paid by hand match: the exact amount,
// or up to an admin fee more, in the same category or a loose one. The same category wins, then the closest amount
export function matchPayment(recs: Recurring[], tx: Payment, choice?: number) {
  const candidates = recs.filter((r) =>
    choice === undefined
      ? !r.autopay &&
        tx.amount >= r.amount &&
        tx.amount - r.amount <= MAX_ADMIN_FEE &&
        (r.category === tx.category || LOOSE_CATEGORIES.has(tx.category))
      : r.id === choice,
  );
  return (
    candidates
      .map((r) => ({ r, due: settles(r, tx.occurred_at) }))
      .filter((m): m is { r: Recurring; due: Date } => m.due !== null)
      .sort(
        (a, b) =>
          Number(b.r.category === tx.category) - Number(a.r.category === tx.category) ||
          // The payment is never below the bill, so the largest bill is the closest
          b.r.amount - a.r.amount ||
          a.due.getTime() - b.due.getTime(),
      )[0] ?? null
  );
}

// Ties a recorded expense to a recurring item. Without a choice it looks for a match, null unlinks
export async function linkPayment(txId: number, choice?: number | null) {
  const [tx] = await sql<(Payment & { type: string; source: string })[]>`
    select type, amount, category, source, occurred_at from transactions where id = ${txId}`;
  // Debits the scheduler wrote already belong to their month
  if (!tx || tx.source === "recurring") return;
  await sql`update transactions set recurring_id = null, recurring_month = null where id = ${txId}`;
  if (tx.type !== "expense" || choice === null) return;
  const match = matchPayment(await getRecurring(true), tx, choice);
  if (!match) return;
  const { year, month } = wibParts(match.due);
  await sql`update transactions set recurring_id = ${match.r.id}, recurring_month = ${monthKey(year, month) + "-01"} where id = ${txId}`;
}

// Salary entered by the user or read from the bank, not written by the scheduler
export async function getRecordedSalaries(): Promise<Date[]> {
  const rows = await sql<{ occurred_at: Date }[]>`
    select occurred_at from transactions where type = 'income' and category = 'Gaji' and source <> 'salary'`;
  return rows.map((r) => r.occurred_at);
}

// Writes salary and automatic debits due by now as transactions
// Dedupe keys make it safe to call on every request
export async function syncScheduled(now = new Date()) {
  const settings = await getSettings();
  const rows: Record<string, unknown>[] = [];

  if (settings.salary_amount > 0 && settings.salary_since) {
    const recorded = await getRecordedSalaries();
    // Walk the month each payday belongs to. A moved payday can land in the month before, so start one early
    const since = wibParts(settings.salary_since);
    for (let month = since.month - 1; ; month++) {
      const pay = plannedPayday(since.year, month);
      if (pay > now) break;
      if (pay < settings.salary_since) continue;
      const key = `salary:${monthKey(since.year, month)}`;
      // The real salary was recorded, so drop the estimate, also one written before the real one came in
      if (salaryFor(pay, recorded)) {
        await sql`delete from transactions where dedupe_key = ${key} and source = 'salary'`;
        continue;
      }
      rows.push({
        type: "income",
        amount: settings.salary_amount,
        category: "Gaji",
        merchant: null,
        note: "Gaji bulanan",
        account: settings.salary_account,
        source: "salary",
        occurred_at: pay,
        recurring_id: null,
        recurring_month: null,
        dedupe_key: key,
      });
    }
  }

  for (const r of await getRecurring(true)) {
    if (!r.autopay) continue;
    for (const due of unpaid(r, new Date(now.getTime() + 1))) {
      const { year, month } = wibParts(due);
      rows.push({
        type: "expense",
        amount: r.amount,
        category: r.category,
        merchant: null,
        note: r.name,
        account: r.account,
        source: "recurring",
        occurred_at: due,
        recurring_id: r.id,
        recurring_month: `${monthKey(year, month)}-01`,
        dedupe_key: `rec:${r.id}:${monthKey(year, month)}`,
      });
    }
  }

  if (rows.length === 0) return;
  await sql`
    insert into transactions ${sql(rows, "type", "amount", "category", "merchant", "note", "account", "source", "occurred_at", "recurring_id", "recurring_month", "dedupe_key")}
    on conflict (dedupe_key) do nothing`;
}
