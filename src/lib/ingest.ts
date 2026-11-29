import "server-only";
import { createHash } from "node:crypto";
import { sql } from "./db";
import { cleanEmail, parseWithAI } from "./ai";
import { syncScheduled } from "./schedule";

export type IngestResult = {
  created: { id: number; type: string; amount: number; category: string; note: string | null; needs_review: boolean }[];
  skipped: { amount: number; reason: string }[];
  duplicate?: boolean;
};

const THREE_DAYS = 3 * 24 * 3600_000;

/**
 * Parses free text or a bank email with AI and records the transactions.
 * Bank emails for auto-debits and salary are skipped when the scheduler already recorded them.
 */
export async function ingest(input: string, source: "ai" | "email", now = new Date()): Promise<IngestResult> {
  await syncScheduled(now);
  const text = source === "email" ? cleanEmail(input) : input.trim().slice(0, 1000);
  if (!text) return { created: [], skipped: [] };

  const emailKey = source === "email" ? "email:" + createHash("sha256").update(text).digest("hex").slice(0, 32) : null;
  if (emailKey) {
    const [seen] = await sql`select 1 from transactions where dedupe_key like ${emailKey + ":%"} limit 1`;
    if (seen) return { created: [], skipped: [], duplicate: true };
  }

  // A bank notification describes one transaction; cap it so a crafted email cannot flood the ledger.
  const parsed = (await parseWithAI(text, now)).slice(0, source === "email" ? 2 : 10);
  const result: IngestResult = { created: [], skipped: [] };

  for (const [i, p] of parsed.entries()) {
    const at = p.occurred_at ?? now;
    if (source === "email") {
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
    const account = p.account ?? (source === "email" ? "Rekening Payroll" : null);
    // Quick notes like "makan 25rb" are saved right away and flagged so the place and account can be filled in later.
    const needsReview = !account || (p.type === "expense" && !p.merchant);
    const [row] = await sql<IngestResult["created"]>`
      insert into transactions (type, amount, category, merchant, note, account, needs_review, source, occurred_at, dedupe_key)
      values (${p.type}, ${p.amount}, ${p.category}, ${p.merchant}, ${p.note}, ${account}, ${needsReview},
              ${source}, ${at}, ${emailKey ? `${emailKey}:${i}` : null})
      on conflict (dedupe_key) do nothing
      returning id, type, amount, category, note, needs_review`;
    if (row) result.created.push(row);
  }
  return result;
}
