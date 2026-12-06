import "server-only";
import { sql } from "./db";
import { getAccountBalances, type AccountBalance } from "./accounts";
import { formatDate, formatRp } from "./format";
import { occurrences, type Recurring } from "./schedule";
import { daysInMonth, wibDate, wibParts } from "./time";

export type CreditTerms = { due_day: number; close_day: number | null };

/**
 * When a credit/PayLater purchase must be paid. A statement covers use up to its closing day
 * (end of month when none is set) and is due on the due day after that closing.
 * Shopee PayLater (closes 20th, due 31st): 21 Nov–20 Dec is due 31 Dec.
 */
export function dueDateFor(usedAt: Date, { due_day, close_day }: CreditTerms) {
  const { year, month, day } = wibParts(usedAt);
  const close = close_day ?? 31;
  let statement = month + (day > Math.min(close, daysInMonth(year, month)) ? 1 : 0);
  if (due_day <= close) statement += 1;
  const d = new Date(Date.UTC(year, statement, 1));
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  return wibDate(y, m, Math.min(due_day, daysInMonth(y, m)), 12);
}

/** Credit terms per credit account name. */
export function creditTerms(accounts: AccountBalance[]) {
  return new Map(
    accounts.flatMap((a) => (a.kind === "credit" && a.due_day ? [[a.name, { due_day: a.due_day, close_day: a.close_day }] as const] : [])),
  );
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
    const due = dueDateFor(at, { due_day: a.due_day!, close_day: a.close_day });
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

export type DueItem = { name: string; due: Date; amount: number };

/** Cash needed in [from, to) for credit accounts: open bills plus future recurring charges billed in that window. */
export function creditDueItems(bills: Bill[], creditRecs: { r: Recurring; terms: CreditTerms }[], now: Date, from: Date, to: Date) {
  const items: DueItem[] = [];
  for (const b of bills) {
    // An overdue bill is still owed, so count it in the window that contains now.
    const due = b.due < now ? now : b.due;
    if (due >= from && due < to) items.push({ name: `Tagihan ${b.account}`, due, amount: b.amount });
  }
  for (const { r, terms } of creditRecs) {
    for (const at of occurrences(r, now, to)) {
      const due = dueDateFor(at, terms);
      if (due >= from && due < to) items.push({ name: `${r.name} (lewat ${r.account})`, due, amount: r.amount });
    }
  }
  return items;
}

export const creditDue = (...args: Parameters<typeof creditDueItems>) =>
  creditDueItems(...args).reduce((sum, i) => sum + i.amount, 0);

/**
 * Message suffix for new entries charged to a credit account, e.g. ". Tagihan Shopee PayLater 31 Des jadi Rp2.270.335",
 * so using PayLater shows right away what it adds up to.
 */
export async function creditNotice(created: { type: string; account: string | null; occurred_at: Date }[]) {
  const charged = created.filter((t) => t.type === "expense" || t.type === "transfer");
  const names = new Set(charged.map((t) => t.account));
  const accounts = (await getAccountBalances()).filter((a) => a.kind === "credit" && a.due_day && names.has(a.name));
  if (!accounts.length) return "";
  const bills = await getBills(accounts);
  return accounts
    .map((a) => {
      const t = charged.findLast((x) => x.account === a.name)!;
      const due = dueDateFor(t.occurred_at, { due_day: a.due_day!, close_day: a.close_day });
      const bill = bills.find((b) => b.account === a.name && b.due.getTime() === due.getTime());
      return bill ? `. Tagihan ${a.name} ${formatDate(due)} jadi ${formatRp(bill.amount)}` : "";
    })
    .join("");
}
