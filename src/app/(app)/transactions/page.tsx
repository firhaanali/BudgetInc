import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { getTransactions, totals, type Tx } from "@/lib/data";
import { INVESTMENT } from "@/lib/categories";
import { syncScheduled } from "@/lib/schedule";
import { formatDate } from "@/lib/format";
import { periodOf, shiftPeriod } from "@/lib/time";
import { Money, PageLoading, TxRow } from "@/components/ui";
import { PeriodHeader } from "@/components/period-header";
import { Icon } from "@/components/icons";

export default function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <TransactionList searchParams={searchParams} />
    </Suspense>
  );
}

async function TransactionList({ searchParams }: { searchParams: PageProps<"/transactions">["searchParams"] }) {
  await requirePageSession();
  const raw = Math.trunc(Number((await searchParams).p));
  const offset = Number.isFinite(raw) ? Math.max(-120, Math.min(0, raw)) : 0;
  await syncScheduled();
  const now = new Date();
  const period = shiftPeriod(periodOf(now), offset);
  const txs = await getTransactions(period);

  const groups = new Map<string, Tx[]>();
  for (const t of txs) {
    const key = formatDate(t.occurred_at);
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const { income, expense, invested } = totals(txs);
  const byAccount = new Map<string, number>();
  for (const t of txs) {
    if (t.type === "expense" && t.category !== INVESTMENT) byAccount.set(t.account ?? "Belum diisi", (byAccount.get(t.account ?? "Belum diisi") ?? 0) + t.amount);
  }

  return (
    <div className="space-y-6">
      <PeriodHeader period={period} offset={offset} view="transactions" now={now} />

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl border border-line bg-surface p-3">
          <p className="text-xs text-muted">Masuk</p>
          <Money value={income} className="mt-0.5 block text-[15px] font-medium text-income" />
        </div>
        <div className="rounded-2xl border border-line bg-surface p-3">
          <p className="text-xs text-muted">Keluar{invested > 0 ? " + investasi" : ""}</p>
          <Money value={expense + invested} className="mt-0.5 block text-[15px] font-medium" />
        </div>
      </div>
      {byAccount.size > 0 && (
        <div className="no-scrollbar -mx-4 -mt-3 flex gap-2 overflow-x-auto px-4">
          {[...byAccount.entries()].map(([a, v]) => (
            <span key={a} className="chip shrink-0 tabular-nums">
              {a} <Money value={v} className="text-ink" />
            </span>
          ))}
        </div>
      )}

      {txs.length === 0 && <p className="py-8 text-center text-sm text-muted">Tidak ada transaksi</p>}
      {[...groups.entries()].map(([day, list]) => (
        <section key={day}>
          <h2 className="mb-2 px-1 text-[13px] font-medium text-muted">{day}</h2>
          <div className="card divide-y divide-line py-0">{list.map((t) => <TxRow key={t.id} tx={t} />)}</div>
        </section>
      ))}
      {txs.length > 0 && (
        <a href={`/api/export?p=${offset}`} className="flex items-center justify-center gap-1.5 py-2 text-sm text-accent">
          <Icon name="download" className="h-4 w-4" />
          Unduh CSV periode ini
        </a>
      )}
    </div>
  );
}
