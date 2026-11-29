import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { getBudgetLimits } from "@/lib/budgets";
import { getInsights } from "@/lib/insights";
import { EXPENSE_CATEGORIES, INVESTMENT } from "@/lib/categories";
import { PageLoading, PageTitle } from "@/components/ui";
import { BudgetForm } from "@/components/budget-form";

export default function BatasPage() {
  return (
    <>
      <PageTitle back="/atur">Batas pengeluaran</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requirePageSession();
  const [limits, insights] = await Promise.all([getBudgetLimits(), getInsights(0)]);
  // Average per past period helps pick a realistic limit.
  const past = insights.trend.slice(0, -1).filter((p) => p.categories.length > 0);
  const rows = EXPENSE_CATEGORIES.filter((c) => c !== INVESTMENT).map((category) => {
    const totals = past.map((p) => p.categories.find((c) => c.name === category)?.amount ?? 0);
    const average = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : null;
    return {
      category,
      limit: limits.get(category) ?? null,
      spent: insights.categories.find((c) => c.name === category)?.amount ?? 0,
      average: average && average > 0 ? average : null,
    };
  });
  return (
    <div className="space-y-3">
      <p className="px-1 text-xs text-muted">Batas berlaku per periode gajian. Kosongkan untuk tanpa batas</p>
      <BudgetForm rows={rows} />
    </div>
  );
}
