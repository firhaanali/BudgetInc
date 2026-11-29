import "server-only";
import { sql } from "./db";
import { MERCHANT_KEY_SQL, merchantKey } from "./merchant-key";

export type MerchantRule = { category: string; account: string | null };

export async function getMerchantRule(merchant: string | null): Promise<MerchantRule | null> {
  const key = merchantKey(merchant);
  if (!key) return null;
  const [rule] = await sql<MerchantRule[]>`select category, account from merchant_rules where key = ${key}`;
  return rule ?? null;
}

/**
 * Remembers the category and account the user picked for a merchant, then fills in other entries from the
 * same merchant that are still waiting for details. Returns how many waiting entries were completed.
 */
export async function learnMerchant(merchant: string | null, category: string, account: string | null): Promise<number> {
  const key = merchantKey(merchant);
  if (!key) return 0;
  await sql`
    insert into merchant_rules (key, category, account) values (${key}, ${category}, ${account})
    on conflict (key) do update set category = excluded.category, account = coalesce(excluded.account, merchant_rules.account), updated_at = now()`;
  if (!account) return 0;
  const done = await sql`
    update transactions set category = ${category}, account = ${account}, needs_review = false
    where needs_review and type = 'expense' and account is null and ${sql.unsafe(MERCHANT_KEY_SQL)} = ${key}
    returning id`;
  return done.length;
}
