import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getTransactions, totals, type Tx } from "@/lib/data";
import { INVESTMENT } from "@/lib/categories";
import { syncScheduled } from "@/lib/schedule";
import { formatDate, formatPeriod } from "@/lib/format";
import { periodOf, shiftPeriod } from "@/lib/time";
import { Money, PageLoading, TxRow } from "@/components/ui";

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
  const { income, expense, invested } = totals(txs);
  const byAccount = new Map<string, number>();
  for (const t of txs) {
    if (t.type === "expense" && t.category !== INVESTMENT) byAccount.set(t.account ?? "Belum diisi", (byAccount.get(t.account ?? "Belum diisi") ?? 0) + t.amount);
  }
  const href = (o: number) => (o === 0 ? "/transactions" : `/transactions?p=${o}`);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <NavArrow href={href(offset - 1)} label="Periode sebelumnya" d="M15 6l-6 6 6 6" />
          <h1 className="text-xl font-semibold tracking-tight tabular-nums">{formatPeriod(period)}</h1>
          <NavArrow href={offset < 0 ? href(offset + 1) : undefined} label="Periode berikutnya" d="M9 6l6 6-6 6" />
        </div>
        <Link href="/transactions/new" className="btn h-10 px-4 py-0 text-sm">Tambah</Link>
      </header>

      <div className="space-y-1 text-sm text-muted tabular-nums">
        <p>
          Masuk <Money value={income} className="text-ink" /> · Keluar <Money value={expense} className="text-ink" />
          {invested > 0 && <> · Investasi <Money value={invested} className="text-ink" /></>}
        </p>
        {byAccount.size > 0 && (
          <p className="text-xs">
            {[...byAccount.entries()].map(([a, v], i) => (
              <span key={a}>{i > 0 && " · "}{a} <Money value={v} /></span>
            ))}
          </p>
        )}
      </div>

      {txs.length === 0 && <p className="py-8 text-center text-sm text-muted">Tidak ada transaksi</p>}
      {[...groups.entries()].map(([day, list]) => (
        <section key={day}>
          <h2 className="mb-2 text-sm font-medium text-muted">{day}</h2>
          <div className="card divide-y divide-line py-0">{list.map((t) => <TxRow key={t.id} tx={t} />)}</div>
        </section>
      ))}
    </div>
  );
}

function NavArrow({ href, label, d }: { href?: string; label: string; d: string }) {
  const icon = (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
  if (!href) return <span className="flex h-9 w-9 items-center justify-center text-line">{icon}</span>;
  return (
    <Link href={href} aria-label={label} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors active:bg-soft">
      {icon}
    </Link>
  );
}
