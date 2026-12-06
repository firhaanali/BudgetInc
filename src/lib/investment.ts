import "server-only";
import { sql } from "./db";
import { INVESTMENT, INVESTMENT_RETURN } from "./categories";
import { summarizeInvestment, type Flow, type ValueEntry } from "./investment-math";

export async function getInvestment() {
  const [flows, [last], [settings]] = await Promise.all([
    sql<Flow[]>`
      select case when type = 'expense' then amount else -amount end::bigint as amount, occurred_at as at
      from transactions
      where (type = 'expense' and category = ${INVESTMENT}) or (type = 'income' and category = ${INVESTMENT_RETURN})`,
    sql<ValueEntry[]>`select value, recorded_at from investment_values order by recorded_at desc limit 1`,
    sql<{ investment_target: number | null }[]>`select investment_target from settings where id = 1`,
  ]);
  return summarizeInvestment(flows, last ?? null, settings?.investment_target ?? null);
}
