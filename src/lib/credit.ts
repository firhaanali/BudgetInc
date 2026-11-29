import "server-only";
import { sql } from "./db";
import type { AccountBalance } from "./accounts";
import { occurrences, type Recurring } from "./schedule";
import { daysInMonth, wibDate, wibParts } from "./time";

/** A credit/PayLater statement model: what is used in month M is paid on the due day of month M+1. */
export function dueDateFor(usedAt: Date, dueDay: number) {
  const { year, month } = wibParts(usedAt);
  const d = new Date(Date.UTC(year, month + 1, 1));
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  return wibDate(y, m, Math.min(dueDay, daysInMonth(y, m)), 12);
}

export type Bill = { account: string; amount: number; due: Date };

type CreditTx = { type: string; amount: number; account: string | null; to_account: string | null; occurred_at: Date };

/**
 * Unpaid bills of one credit account from its entered balance and later movements, oldest first.
 * Payments and refunds settle the oldest month first.
 */
export function billsFromHistory(a: AccountBalance, txs: CreditTx[]): Bill[] {
  if (a.kind !== "credit" || !a.balance_at || !a.due_day) return [];
  // Debt is positive here. The entered balance belongs to the month it was entered.
  const months: { due: Date; amount: number }[] = [];
  const add = (at: Date, amount: number) => {
    const due = dueDateFor(at, a.due_day!);
    const last = months.at(-1);
    if (last && last.due.getTime() === due.getTime()) last.amount += amount;
    else months.push({ due, amount });
  };
  if (a.opening_balance < 0) add(a.balance_at, -a.opening_balance);

  let paid = 0;
  for (const t of txs) {
    const charged = (t.type === "expense" || t.type === "transfer") && t.account === a.name;
    const refunded = (t.type === "income" && t.account === a.name) || (t.type === "transfer" && t.to_account === a.name);
    if (charged) add(t.occurred_at, t.amount);
    else if (refunded) paid += t.amount;
  }
  const bills: Bill[] = [];
  for (const m of months) {
    const settle = Math.min(paid, m.amount);
    paid -= settle;
    if (m.amount - settle > 0) bills.push({ account: a.name, amount: m.amount - settle, due: m.due });
  }
  return bills;
}

/** Unpaid bills for every credit account. */
export async function getBills(accounts: AccountBalance[]): Promise<Bill[]> {
  const bills: Bill[] = [];
  for (const a of accounts) {
    if (a.kind !== "credit" || !a.balance_at || !a.due_day) continue;
    const txs = await sql<CreditTx[]>`
      select type, amount, account, to_account, occurred_at from transactions
      where (account = ${a.name} or to_account = ${a.name}) and occurred_at > ${a.balance_at}
      order by occurred_at`;
    bills.push(...billsFromHistory(a, txs));
  }
  return bills;
}

/** Cash needed in [from, to) for credit accounts: open bills plus future recurring charges billed in that window. */
export function creditDue(bills: Bill[], creditRecs: { r: Recurring; dueDay: number }[], now: Date, from: Date, to: Date) {
  let total = 0;
  for (const b of bills) {
    // An overdue bill is still owed, so count it in the window that contains now.
    const due = b.due < now ? now : b.due;
    if (due >= from && due < to) total += b.amount;
  }
  for (const { r, dueDay } of creditRecs) {
    for (const at of occurrences(r, now, to)) {
      const due = dueDateFor(at, dueDay);
      if (due >= from && due < to) total += r.amount;
    }
  }
  return total;
}
