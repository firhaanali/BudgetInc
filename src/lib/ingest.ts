import "server-only";
import { createHash } from "node:crypto";
import { getSettings } from "./settings";
import { sql } from "./db";
import { cleanEmail, parseWithAI } from "./ai";
import { linkPayment, syncScheduled } from "./schedule";
import { getAccounts, resolveAccount } from "./accounts";
import { getMerchantRule } from "./merchants";

export type IngestResult = {
  created: {
    id: number;
    type: string;
    amount: number;
    category: string;
    note: string | null;
    needs_review: boolean;
    account: string | null;
    occurred_at: Date;
  }[];
  skipped: { amount: number; reason: string }[];
  duplicate?: boolean;
};

const THREE_DAYS = 3 * 24 * 3600_000;

const hash = (v: string) => createHash("sha256").update(v).digest("hex").slice(0, 32);
// The same photo sent twice is recorded once, whichever way it was saved
export const receiptKey = (image: string) => "receipt:" + hash(image);

// Bank emails for salary and auto debits are skipped when the scheduler already recorded them
export async function ingest(
  input: string,
  source: "ai" | "email",
  { now = new Date(), image, key }: { now?: Date; image?: string; key?: string } = {},
): Promise<IngestResult> {
  await syncScheduled(now);
  const text = source === "email" ? cleanEmail(input) : input.trim().slice(0, 1000) || (image ? "Foto struk" : "");
  if (!text) return { created: [], skipped: [] };

  // The same email, photo or note sent again by the phone is recorded only once
  const emailKey =
    source === "email" ? "email:" + hash(text) : image ? receiptKey(image) : key ? "note:" + hash(key) : null;
  if (emailKey) {
    const [seen] = await sql`select 1 from transactions where dedupe_key like ${emailKey + ":%"} limit 1`;
    if (seen) return { created: [], skipped: [], duplicate: true };
  }

  // A bank email describes one transaction, so the count is capped against crafted emails
  const [accounts, { salary_account }] = await Promise.all([getAccounts(), getSettings()]);
  const parsed = (await parseWithAI(text, now, accounts, salary_account, image)).slice(0, source === "email" ? 2 : image ? 1 : 10);
  const result: IngestResult = { created: [], skipped: [] };

  for (const [i, p] of parsed.entries()) {
    const at = p.occurred_at ?? now;
    if (source === "email" && p.type !== "transfer") {
      const [scheduled] = await sql`
        select id from transactions
        where type = ${p.type} and amount = ${p.amount} and source in ('recurring', 'salary')
          and occurred_at between ${new Date(at.getTime() - THREE_DAYS)} and ${new Date(at.getTime() + THREE_DAYS)}
        limit 1`;
      if (scheduled) {
        result.skipped.push({ amount: p.amount, reason: "Sudah tercatat otomatis (gaji/cicilan/langganan)" });
        continue;
      }
    }
    // Only the user's own notes may create accounts. A bank email can only match existing ones
    const opts = { create: source === "ai" };
    // A merchant the user corrected before keeps the category and account they chose
    const rule = p.type === "expense" ? await getMerchantRule(p.merchant) : null;
    const category = rule?.category ?? p.category;
    const account = (await resolveAccount(p.account, accounts, opts)) ?? rule?.account ?? (source === "email" ? salary_account : null);
    const toAccount = p.type === "transfer" ? await resolveAccount(p.to_account, accounts, opts) : null;
    // Quick notes are saved right away and flagged so place and account can be added later
    // A friend paying needs no place
    const owedToFriend = /^utang\b/i.test(account ?? "");
    const needsReview =
      !account || (p.type === "transfer" ? !toAccount : p.type === "expense" && !p.merchant && !owedToFriend);
    const [row] = await sql<IngestResult["created"]>`
      insert into transactions (type, amount, category, merchant, note, account, to_account, needs_review, source, occurred_at, dedupe_key)
      values (${p.type}, ${p.amount}, ${category}, ${p.type === "transfer" ? null : p.merchant}, ${p.note}, ${account}, ${toAccount}, ${needsReview},
              ${source}, ${at}, ${emailKey ? `${emailKey}:${i}` : null})
      on conflict (dedupe_key) do nothing
      returning id, type, amount, category, note, needs_review, account, occurred_at`;
    if (row) {
      if (row.type === "expense") await linkPayment(row.id);
      result.created.push(row);
    }
  }
  return result;
}
