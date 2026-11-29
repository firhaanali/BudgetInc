import "server-only";
import { sql } from "./db";
import { getTransactions } from "./data";
import { INVESTMENT } from "./categories";
import { periodDays, periodOf } from "./time";

export type BudgetStatus = {
  category: string;
  limit: number;
  spent: number;
  ratio: number;
  /** Share of the period already passed, to compare spending pace against. */
  pace: number;
};

export async function getBudgetLimits(): Promise<Map<string, number>> {
  const rows = await sql<{ category: string; amount: number }[]>`select category, amount from category_budgets`;
  return new Map(rows.map((r) => [r.category, r.amount]));
}

/** Spending against each category limit in the current pay period, most used first. */
export async function getBudgetStatus(now = new Date()): Promise<BudgetStatus[]> {
  const limits = await getBudgetLimits();
  if (limits.size === 0) return [];
  const period = periodOf(now);
  const txs = await getTransactions(period);
  const { total, elapsed } = periodDays(period, now);
  const spent = new Map<string, number>();
  for (const t of txs) {
    if (t.type !== "expense" || t.category === INVESTMENT) continue;
    spent.set(t.category, (spent.get(t.category) ?? 0) + t.amount);
  }
  return [...limits.entries()]
    .map(([category, limit]) => {
      const s = spent.get(category) ?? 0;
      return { category, limit, spent: s, ratio: s / limit, pace: elapsed / total };
    })
    .sort((a, b) => b.ratio - a.ratio);
}
