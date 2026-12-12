import "server-only";
import { sql } from "./db";

export type DebtAccount = { name: string; kind: "owe" | "owed" };
export type DebtTx = { amount: number; note: string | null; merchant: string | null; account: string | null; to_account: string | null; occurred_at: Date };
export type DebtEntry = { at: Date; note: string; amount: number };
export type FriendDebt = {
  person: string;
  // Positive when the friend owes the user, negative when the user owes the friend
  net: number;
  owed: number;
  owe: number;
  entries: DebtEntry[];
  phone?: string | null;
};

export const personOf = (account: string) => account.replace(/^(utang|piutang)\s+/i, "");

// One line per friend: what they owe minus what the user owes them, with the entries since it was last settled
export function friendLedger(accounts: DebtAccount[], txs: DebtTx[]): FriendDebt[] {
  const kinds = new Map(accounts.map((a) => [a.name, a.kind]));
  const key = (name: string) => personOf(name).toLowerCase();
  const people = new Map<string, FriendDebt>();
  for (const a of accounts) {
    if (!people.has(key(a.name))) people.set(key(a.name), { person: personOf(a.name), net: 0, owed: 0, owe: 0, entries: [] });
  }
  for (const t of [...txs].sort((a, b) => a.occurred_at.getTime() - b.occurred_at.getTime())) {
    const from = t.account && kinds.has(t.account) ? t.account : null;
    const to = t.to_account && kinds.has(t.to_account) ? t.to_account : null;
    // Netting a friend's debt against what the user owes them moves nothing
    if (from && to && key(from) === key(to)) {
      for (const [name, sign] of [[from, -1], [to, 1]] as const) {
        const f = people.get(key(name))!;
        if (kinds.get(name) === "owed") f.owed += sign * t.amount;
        else f.owe -= sign * t.amount;
      }
      continue;
    }
    const name = to ?? from;
    if (!name) continue;
    const f = people.get(key(name))!;
    // Money into a debt account raises what the friend owes, or lowers what the user owes
    const amount = to ? t.amount : -t.amount;
    if (kinds.get(name) === "owed") f.owed += amount;
    else f.owe -= amount;
    if (f.net === 0) f.entries = [];
    f.net += amount;
    f.entries.push({ at: t.occurred_at, note: t.note ?? t.merchant ?? "Tanpa catatan", amount });
  }
  return [...people.values()].filter((f) => f.net !== 0 || (f.owed > 0 && f.owe > 0));
}

// Saved WhatsApp numbers by lowercased friend name
export async function getPhones(): Promise<Map<string, string>> {
  const rows = await sql<{ key: string; phone: string }[]>`select key, phone from friends`;
  return new Map(rows.map((r) => [r.key, r.phone]));
}

export async function getFriendDebts(): Promise<FriendDebt[]> {
  const accounts = await sql<DebtAccount[]>`select name, kind from accounts where kind in ('owe', 'owed')`;
  if (!accounts.length) return [];
  const names = accounts.map((a) => a.name);
  const [txs, phones] = await Promise.all([
    sql<DebtTx[]>`
      select amount, note, merchant, account, to_account, occurred_at from transactions
      where account in ${sql(names)} or to_account in ${sql(names)}`,
    getPhones(),
  ]);
  return friendLedger(accounts, txs).map((f) => ({ ...f, phone: phones.get(f.person.toLowerCase()) ?? null }));
}
