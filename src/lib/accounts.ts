import "server-only";
import { sql } from "./db";

const MAX_ACCOUNTS = 20;

export async function getAccounts(): Promise<string[]> {
  const rows = await sql<{ name: string }[]>`select name from accounts order by id`;
  return rows.map((r) => r.name);
}

/**
 * Returns the stored name for an account, matching case-insensitively.
 * Unknown names are created (so "OVO" or "GoPay" from a note becomes a new account) up to a fixed limit.
 */
export async function resolveAccount(name: unknown, known: string[], { create = true } = {}): Promise<string | null> {
  if (typeof name !== "string") return null;
  // Account names end up in the AI prompt, so keep them to plain short words.
  const clean = name.replace(/[^\p{L}\p{N} .&-]/gu, "").trim().replace(/\s+/g, " ").slice(0, 24);
  // A name needs a letter, so amounts or account numbers the AI picks up never become accounts.
  if (!/\p{L}/u.test(clean)) return null;
  const match = known.find((k) => k.toLowerCase() === clean.toLowerCase());
  if (match) return match;
  if (!create || known.length >= MAX_ACCOUNTS) return null;
  // "Utang Budi" / "Piutang Budi" track money owed between the user and a friend; they count every entry.
  const kind = /^utang\b/i.test(clean) ? "owe" : /^piutang\b/i.test(clean) ? "owed" : "cash";
  await sql`
    insert into accounts (name, kind, opening_balance, balance_at)
    values (${clean}, ${kind}, 0, ${kind === "cash" ? null : new Date(0)})
    on conflict do nothing`;
  known.push(clean);
  return clean;
}

export type AccountBalance = {
  name: string;
  balance: number | null;
  kind: "cash" | "credit" | "owe" | "owed";
  due_day: number | null;
  close_day: number | null;
  balance_at: Date | null;
  opening_balance: number;
};

/**
 * Balance = the balance the user last entered plus every movement that happened after it.
 * Accounts without an entered balance return null.
 */
export async function getAccountBalances(): Promise<AccountBalance[]> {
  return sql<AccountBalance[]>`
    select a.name, a.kind, a.due_day, a.close_day, a.balance_at, a.opening_balance,
      case when a.balance_at is null then null else a.opening_balance + coalesce(sum(
        case
          when t.type = 'income' and t.account = a.name then t.amount
          when t.type in ('expense', 'transfer') and t.account = a.name then -t.amount
          when t.type = 'transfer' and t.to_account = a.name then t.amount
          else 0
        end), 0) end::bigint as balance
    from accounts a
    left join transactions t
      on (t.account = a.name or t.to_account = a.name) and t.occurred_at > a.balance_at
    group by a.id
    order by a.id`;
}
