import "server-only";
import { sql } from "./db";
import { loadHolidays } from "./holidays";
import { getRecordedSalaries } from "./schedule";
import { DEFAULT_PAY_RULE, setPayRule, setSalaryDays, type PayRule } from "./time";

// Every period calculation needs the holidays, the payday rule and the days the salary really came in
export async function loadCalendar() {
  const [[s], , salaries] = await Promise.all([
    sql<{ payday_day: number; payday_shift: PayRule["shift"] }[]>`select payday_day, payday_shift from settings where id = 1`,
    loadHolidays(),
    getRecordedSalaries(),
  ]);
  setPayRule(s ? { day: s.payday_day, shift: s.payday_shift } : DEFAULT_PAY_RULE);
  setSalaryDays(salaries);
}
