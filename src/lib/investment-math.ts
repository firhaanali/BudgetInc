export type Flow = { amount: number; at: Date };
export type ValueEntry = { value: number; recorded_at: Date };

// Buys are positive and withdrawals negative. A withdrawal never takes the capital below zero,
// so selling something bought before tracking started does not eat into later buys
export function summarizeInvestment(flows: Flow[], last: ValueEntry | null, target: number | null) {
  const sorted = [...flows].sort((a, b) => a.at.getTime() - b.at.getTime());
  const capital = sorted.reduce((sum, f) => Math.max(0, sum + f.amount), 0);
  // Buys after the last entered value are added to it until the user enters a new one
  const value = last
    ? Math.max(0, last.value + sorted.filter((f) => f.at > last.recorded_at).reduce((s, f) => s + f.amount, 0))
    : capital;
  const gain = last ? value - capital : 0;
  return {
    capital,
    value,
    gain,
    gainRate: capital > 0 ? gain / capital : 0,
    target,
    progress: target ? Math.min(1, value / target) : null,
    valueAt: last?.recorded_at ?? null,
  };
}
