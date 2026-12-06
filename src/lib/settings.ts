import "server-only";
import { sql } from "./db";

export const DEFAULT_SALARY_ACCOUNT = "Rekening Gaji";

export type Settings = {
  salary_amount: number;
  salary_since: Date | null;
  reconciled_at: Date | null;
  payday_day: number;
  payday_shift: "before" | "after" | "none";
  salary_account: string;
};

/** The salary account falls back to the first cash account until the user picks one. */
export async function getSettings(): Promise<Settings> {
  const [s] = await sql<Settings[]>`
    select salary_amount, salary_since, reconciled_at, payday_day, payday_shift,
      coalesce(salary_account, (select name from accounts where kind = 'cash' order by id limit 1), ${DEFAULT_SALARY_ACCOUNT}) as salary_account
    from settings where id = 1`;
  return s ?? { salary_amount: 0, salary_since: null, reconciled_at: null, payday_day: 25, payday_shift: "before", salary_account: DEFAULT_SALARY_ACCOUNT };
}

