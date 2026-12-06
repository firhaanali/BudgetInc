import "server-only";
import { getTransactions, totals, type Tx } from "./data";
import { syncScheduled } from "./schedule";
import { INVESTMENT } from "./categories";
import { merchantKey } from "./merchant-key";
import { daysBetween, periodOf, shiftPeriod, wibParts, type Period, periodDays } from "./time";

const FOOD = "Makan & Minum";
const FIXED = new Set(["Cicilan", "Tempat Tinggal", "Tagihan", "Langganan"]);
const WEEKDAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const HISTORY = 6;
const MIN_TRACKED = 15;

const isSpending = (t: Tx) => t.type === "expense" && t.category !== INVESTMENT;
const sum = (txs: Tx[]) => txs.reduce((s, t) => s + t.amount, 0);

// One pay period compared with the periods before it
export async function getInsights(offset: number, now = new Date()) {
  await syncScheduled(now);
  const period = shiftPeriod(periodOf(now), offset);
  const first = shiftPeriod(period, -(HISTORY - 1));
  const all = await getTransactions({ start: first.start, end: period.end });

  const periods: { period: Period; txs: Tx[] }[] = [];
  for (let p = first; p.start <= period.start; p = shiftPeriod(p, 1)) {
    periods.push({ period: p, txs: all.filter((t) => t.occurred_at >= p.start && t.occurred_at < p.end) });
  }
  const current = periods.at(-1)!;
  // Comparing against a barely tracked period is misleading, so earlier periods need enough entries
  const past = periods.slice(0, -1).filter((p) => p.txs.filter((t) => t.source !== "salary" && t.source !== "recurring").length >= MIN_TRACKED);

  const running = offset === 0;
  const { total: totalDays, elapsed } = periodDays(period, now);
  const days = running ? elapsed : totalDays;

  const t = totals(current.txs);
  const spending = current.txs.filter(isSpending);
  const total = sum(spending);
  const percents = wholePercents(t.categories.map((c) => c.amount));
  const categories = t.categories.map((c, i) => ({ ...c, share: total ? c.amount / total : 0, percent: percents[i] }));
  const variableTop = categories.find((c) => !FIXED.has(c.name));

  const food = spending.filter((x) => x.category === FOOD);
  const foodTotal = sum(food);
  const pastFoodPerDay = past.length
    ? past.reduce((s, p) => s + sum(p.txs.filter((x) => isSpending(x) && x.category === FOOD)), 0) /
      past.reduce((s, p) => s + daysBetween(p.period.start, p.period.end), 0)
    : null;

  // Where each category's money went, with spellings of the same place grouped
  const places = new Map<string, Map<string, { name: string; amount: number; count: number }>>();
  for (const x of spending) {
    const byPlace = places.get(x.category) ?? new Map();
    places.set(x.category, byPlace);
    const key = merchantKey(x.merchant) ?? "";
    const p = byPlace.get(key) ?? { name: key ? x.merchant! : "Tanpa tempat", amount: 0, count: 0 };
    p.amount += x.amount;
    p.count += 1;
    // Prefer a properly capitalised spelling over a quickly typed lowercase one
    if (key && p.name === p.name.toLowerCase() && x.merchant !== x.merchant!.toLowerCase()) p.name = x.merchant!;
    byPlace.set(key, p);
  }
  const placesByCategory = Object.fromEntries(
    [...places].map(([category, byPlace]) => [category, [...byPlace.values()].sort((a, b) => b.amount - a.amount)]),
  );

  const byWeekday = Array<number>(7).fill(0);
  for (const x of spending) if (!FIXED.has(x.category)) byWeekday[wibParts(x.occurred_at).weekday] += x.amount;
  const peakDay = byWeekday.indexOf(Math.max(...byWeekday));

  const pastTotals = past.map((p) => sum(p.txs.filter(isSpending)));
  const pastAverage = pastTotals.length ? pastTotals.reduce((a, b) => a + b, 0) / pastTotals.length : null;

  return {
    period,
    running,
    days,
    totalDays,
    total,
    income: t.income,
    invested: t.invested,
    // Money left from this period's income after spending and investing
    left: t.income - total - t.invested,
    pastAverage,
    categories,
    variableTop,
    food: {
      total: foodTotal,
      count: food.length,
      perDay: foodTotal / days,
      perMeal: food.length ? foodTotal / food.length : 0,
      projected: running ? (foodTotal / days) * totalDays : null,
      pastPerDay: pastFoodPerDay,
    },
    placesByCategory,
    peakDay: days >= 7 && byWeekday[peakDay] > 0 ? { name: WEEKDAYS[peakDay], amount: byWeekday[peakDay] } : null,
    biggest: [...spending].filter((x) => x.source !== "recurring").sort((a, b) => b.amount - a.amount).slice(0, 3),
    trend: periods.map((p) => ({
      start: p.period.start,
      categories: totals(p.txs).categories,
    })),
  };
}

// Rounds shares so they add up to exactly 100, giving leftover points to the largest remainders
export function wholePercents(amounts: number[]) {
  const total = amounts.reduce((a, b) => a + b, 0);
  if (!total) return amounts.map(() => 0);
  const raw = amounts.map((a) => (a / total) * 100);
  const out = raw.map(Math.floor);
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]);
  const missing = 100 - out.reduce((a, b) => a + b, 0);
  for (let k = 0; k < missing; k++) out[order[k][1]]++;
  return out;
}
