import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getTransactions, type Tx } from "@/lib/data";
import { syncScheduled } from "@/lib/schedule";
import { formatDate, formatPeriod } from "@/lib/format";
import { periodOf, shiftPeriod } from "@/lib/time";
import { Money, PageLoading, PageTitle, TxRow } from "@/components/ui";

export default function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <TransactionList searchParams={searchParams} />
    </Suspense>
  );
}

async function TransactionList({ searchParams }: { searchParams: PageProps<"/transactions">["searchParams"] }) {
  await connection();
  const raw = Math.trunc(Number((await searchParams).p));
  const offset = Number.isFinite(raw) ? Math.max(-120, Math.min(0, raw)) : 0;
  await syncScheduled();
  const period = shiftPeriod(periodOf(new Date()), offset);
  const txs = await getTransactions(period);

  const groups = new Map<string, Tx[]>();
  for (const t of txs) {
    const key = formatDate(t.occurred_at);
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const income = txs.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const expense = txs.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <PageTitle sub={formatPeriod(period)}>Transaksi</PageTitle>
        <Link href="/transactions/new" className="btn px-3 py-2 text-sm">+ Manual</Link>
      </div>

      <div className="flex items-center justify-between text-sm">
        <Link href={`/transactions?p=${offset - 1}`} className="btn-ghost px-3 py-2">← Sebelumnya</Link>
        {offset < 0 && <Link href={offset + 1 === 0 ? "/transactions" : `/transactions?p=${offset + 1}`} className="btn-ghost px-3 py-2">Berikutnya →</Link>}
      </div>

      <div className="card grid grid-cols-2 gap-3 text-sm">
        <div><p className="text-muted">Masuk</p><Money value={income} signed="income" className="font-medium" /></div>
        <div><p className="text-muted">Keluar</p><Money value={expense} signed="expense" className="font-medium" /></div>
      </div>

      {txs.length === 0 && <p className="py-8 text-center text-sm text-muted">Tidak ada transaksi.</p>}
      {[...groups.entries()].map(([day, list]) => (
        <section key={day}>
          <h2 className="mb-1 px-1 text-xs font-medium text-muted">{day}</h2>
          <div className="card divide-y divide-line py-0">{list.map((t) => <TxRow key={t.id} tx={t} />)}</div>
        </section>
      ))}
    </div>
  );
}
