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
  if (!clean) return null;
  const match = known.find((k) => k.toLowerCase() === clean.toLowerCase());
  if (match) return match;
  if (!create || known.length >= MAX_ACCOUNTS) return null;
  await sql`insert into accounts (name) values (${clean}) on conflict do nothing`;
  known.push(clean);
  return clean;
}
