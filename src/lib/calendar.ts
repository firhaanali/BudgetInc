import "server-only";
import { sql } from "./db";
import { loadHolidays } from "./holidays";
import { DEFAULT_PAY_RULE, setPayRule, type PayRule } from "./time";

/** Loads holidays and the user's payday rule; every period calculation depends on both. */
export async function loadCalendar() {
  const [[s]] = await Promise.all([
    sql<{ payday_day: number; payday_shift: PayRule["shift"] }[]>`select payday_day, payday_shift from settings where id = 1`,
    loadHolidays(),
  ]);
  setPayRule(s ? { day: s.payday_day, shift: s.payday_shift } : DEFAULT_PAY_RULE);
}
