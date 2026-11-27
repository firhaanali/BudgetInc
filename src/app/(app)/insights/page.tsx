import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getInsights } from "@/lib/data";
import { EXPENSE_CATEGORIES } from "@/lib/categories";
import { formatDate, formatMonth } from "@/lib/format";
import { Money, PageLoading, PageTitle } from "@/components/ui";

export default function InsightsPage({ searchParams }: PageProps<"/insights">) {
  return (
    <>
      <PageTitle sub="6 periode gajian terakhir">Analisis</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Insights searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Insights({ searchParams }: { searchParams: PageProps<"/insights">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const selected = EXPENSE_CATEGORIES.find((c) => c === sp.cat) ?? "Makan & Minum";
  const { periods, installments } = await getInsights();

  const series = periods.map((p) => ({
    label: formatDate(p.period.start),
    amount: p.categories.find((c) => c.name === selected)?.amount ?? 0,
  }));
  const max = Math.max(1, ...series.map((s) => s.amount));
  const past = series.slice(0, -1).filter((s) => s.amount > 0);
  const avg = past.length ? past.reduce((a, b) => a + b.amount, 0) / past.length : 0;
  const current = series.at(-1)!.amount;
  const previous = series.at(-2)?.amount ?? 0;
  const change = previous > 0 ? ((current - previous) / previous) * 100 : null;

  const debtLeft = installments.reduce((s, i) => s + i.progress.remainingAmount, 0);
  const maxFlow = Math.max(1, ...periods.flatMap((p) => [p.income, p.expense]));

  return (
    <div className="space-y-4">
      <section className="card">
        <div className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto pb-1">
          {EXPENSE_CATEGORIES.map((c) => (
            <Link
              key={c}
              href={`/insights?cat=${encodeURIComponent(c)}`}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs ${c === selected ? "border-accent bg-accent text-accent-ink" : "border-line text-muted"}`}
              scroll={false}
            >
              {c}
            </Link>
          ))}
        </div>
        <p className="text-sm text-muted">{selected} periode ini</p>
        <Money value={current} className="text-3xl font-semibold tracking-tight" />
        <p className="mt-1 text-xs text-muted">
          {change !== null ? `${change >= 0 ? "Naik" : "Turun"} ${Math.abs(change).toFixed(0)}% dari periode lalu · ` : ""}
          Rata-rata {avg ? <Money value={avg} /> : "–"} per periode
        </p>
        <div className="mt-5 flex h-36 items-end gap-2">
          {series.map((s, i) => (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
              <span className="text-[10px] tabular-nums text-muted">{s.amount ? Math.round(s.amount / 1000).toLocaleString("id-ID") + "rb" : ""}</span>
              <div
                className={`w-full rounded-md ${i === series.length - 1 ? "bg-accent" : "bg-soft"}`}
                style={{ height: `${Math.max(2, (s.amount / max) * 100)}%` }}
              />
              <span className="text-[10px] text-muted">{s.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Masuk vs keluar</h2>
        <ul className="space-y-3">
          {periods.filter((p) => p.income || p.expense).map((p) => (
            <li key={p.period.start.toISOString()} className="text-sm">
              <div className="flex justify-between">
                <span>{formatDate(p.period.start)}</span>
                <Money value={p.income - p.expense} className={`font-medium ${p.income - p.expense < 0 ? "text-expense" : ""}`} />
              </div>
              <div className="mt-1 space-y-0.5">
                <div className="h-1.5 rounded-full bg-income" style={{ width: `${(p.income / maxFlow) * 100}%` }} />
                <div className="h-1.5 rounded-full bg-expense" style={{ width: `${(p.expense / maxFlow) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">Hijau pemasukan, merah pengeluaran. Angka kanan = selisih.</p>
      </section>

      <section className="card">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-semibold">Sisa cicilan</h2>
          <Money value={debtLeft} className="font-semibold" />
        </div>
        {installments.length === 0 ? (
          <p className="text-sm text-muted">Belum ada cicilan. Tambahkan di menu Rutin.</p>
        ) : (
          <ul className="divide-y divide-line">
            {installments.map(({ r, progress }) => (
              <li key={r.id} className="flex justify-between gap-3 py-2.5 text-sm">
                <div>
                  <p>{r.name}</p>
                  <p className="text-xs text-muted">
                    Sisa {progress.remaining}× · lunas {formatMonth(new Date(`${r.end_month}T12:00:00+07:00`))}
                  </p>
                </div>
                <Money value={progress.remainingAmount} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
