import "server-only";
import { sql } from "./db";
import { loadHolidays } from "./holidays";
import { daysInMonth, monthKey, periodOf, startOfWibDay, wibDate, wibParts } from "./time";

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
};

export async function getRecurring(onlyActive = false): Promise<Recurring[]> {
  return sql<Recurring[]>`
    select id, name, kind, amount, category, day_of_month,
           start_month::text as start_month, end_month::text as end_month, active, account, track_from
    from recurring
    ${onlyActive ? sql`where active` : sql``}
    order by active desc, day_of_month, id`;
}

const ym = (s: string) => s.slice(0, 7);

function dueDate(r: Recurring, year: number, month: number) {
  return wibDate(year, month, Math.min(r.day_of_month, daysInMonth(year, month)), 7);
}

function inSchedule(r: Recurring, year: number, month: number) {
  const key = monthKey(year, month);
  return key >= ym(r.start_month) && (!r.end_month || key <= ym(r.end_month));
}

/** Due dates of a recurring item inside [from, to). */
export function occurrences(r: Recurring, from: Date, to: Date): Date[] {
  const out: Date[] = [];
  const f = wibParts(from);
  const t = wibParts(to);
  for (let i = 0; ; i++) {
    const y = f.year + Math.floor((f.month + i) / 12);
    const m = (f.month + i) % 12;
    if (y > t.year || (y === t.year && m > t.month)) break;
    if (!inSchedule(r, y, m)) continue;
    const due = dueDate(r, y, m);
    if (due >= from && due < to) out.push(due);
  }
  return out;
}

/** Installment progress: how many payments in total and how many remain after `now`. */
export function installmentProgress(r: Recurring, now: Date) {
  if (!r.end_month) return null;
  const [sy, sm] = r.start_month.split("-").map(Number);
  const [ey, em] = r.end_month.split("-").map(Number);
  const total = (ey - sy) * 12 + (em - sm) + 1;
  // em is 1-based, so wibDate(ey, em, 1) is the first day after end_month.
  const remaining = occurrences(r, new Date(now.getTime() + 1), wibDate(ey, em, 1)).length;
  return { total, remaining, paid: total - remaining, remainingAmount: remaining * r.amount };
}

export function nextDue(r: Recurring, now: Date): Date | null {
  const { year, month } = wibParts(now);
  return occurrences(r, now, wibDate(year, month + 13, 1))[0] ?? null;
}

/**
 * Writes salary and recurring debits that are due by `now` as transactions.
 * Idempotent through dedupe keys, so it is safe to call on every request.
 */
export async function syncScheduled(now = new Date()) {
  await loadHolidays();
  const [settings] = await sql<{ salary_amount: number; salary_since: Date | null }[]>`
    select salary_amount, salary_since from settings where id = 1`;

  const rows: Record<string, unknown>[] = [];

  if (settings && settings.salary_amount > 0 && settings.salary_since) {
    const p = periodOf(settings.salary_since);
    let pay = p.start >= settings.salary_since ? p.start : p.end;
    while (pay <= now) {
      const { year, month } = wibParts(pay);
      rows.push({
        type: "income",
        amount: settings.salary_amount,
        category: "Gaji",
        merchant: null,
        note: "Gaji bulanan",
        account: "Rekening Payroll",
        source: "salary",
        occurred_at: pay,
        recurring_id: null,
        dedupe_key: `salary:${monthKey(year, month)}`,
      });
      pay = periodOf(pay).end;
    }
  }

  for (const r of await getRecurring(true)) {
    for (const due of occurrences(r, startOfWibDay(r.track_from), new Date(now.getTime() + 1))) {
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
        dedupe_key: `rec:${r.id}:${monthKey(year, month)}`,
      });
    }
  }

  if (rows.length === 0) return;
  await sql`
    insert into transactions ${sql(rows, "type", "amount", "category", "merchant", "note", "account", "source", "occurred_at", "recurring_id", "dedupe_key")}
    on conflict (dedupe_key) do nothing`;
}
