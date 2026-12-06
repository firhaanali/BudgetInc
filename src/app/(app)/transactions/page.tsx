import Link from "next/link";
import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { getTransactions, searchTransactions, totals, type Tx } from "@/lib/data";
import { getAccounts } from "@/lib/accounts";
import { TxFilters } from "@/components/tx-filters";

const dayYear = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric" });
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
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim().slice(0, 80) : "");
  const raw = Math.trunc(Number(sp.p));
  const offset = Number.isFinite(raw) ? Math.max(-120, Math.min(0, raw)) : 0;
  const filter = { q: one(sp.q), category: one(sp.cat), account: one(sp.acc), type: one(sp.type) };
  const filtered = Boolean(filter.q || filter.category || filter.account || filter.type || sp.all === "1");
  // A text search covers every period. Plain filters stay in the chosen period unless all is picked
  const allTime = sp.all === "1" || (Boolean(filter.q) && sp.all !== "0");
  await syncScheduled();
  const now = new Date();
  const period = shiftPeriod(periodOf(now), offset);
  const [txs, accounts] = await Promise.all([
    filtered ? searchTransactions(filter, allTime ? null : period) : getTransactions(period),
    getAccounts(),
  ]);

  const groups = new Map<string, Tx[]>();
  for (const t of txs) {
    const key = allTime ? dayYear.format(t.occurred_at) : formatDate(t.occurred_at);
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

      <TxFilters accounts={accounts} />

      {filtered ? (
        <div className="-mt-2 flex items-center justify-between gap-3 px-1 text-sm">
          <p className="text-muted tabular-nums">
            {txs.length}
            {txs.length >= 300 ? "+" : ""} transaksi{allTime ? "" : " periode ini"}
            {expense + invested > 0 && <> · keluar <Money value={expense + invested} className="text-ink" /></>}
            {income > 0 && <> · masuk <Money value={income} className="text-income" /></>}
          </p>
          <Link href={offset ? `/transactions?p=${offset}` : "/transactions"} className="shrink-0 text-accent">Reset</Link>
        </div>
      ) : (
        <>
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

        </>
      )}

      {txs.length === 0 && <p className="py-8 text-center text-sm text-muted">{filtered ? "Tidak ada yang cocok" : "Tidak ada transaksi"}</p>}
      {groups.size > 0 && (
        <div className="card divide-y divide-line py-0">
          {[...groups.entries()].map(([day, list]) => (
            <section key={day}>
              <h2 className="pt-4 pb-1 text-[13px] font-medium text-muted">{day}</h2>
              <div className="divide-y divide-line">{list.map((t) => <TxRow key={t.id} tx={t} />)}</div>
            </section>
          ))}
        </div>
      )}
      {txs.length > 0 && !filtered && (
        <a href={`/api/export?p=${offset}`} className="flex items-center justify-center gap-1.5 py-2 text-sm text-accent">
          <Icon name="download" className="h-4 w-4" />
          Unduh CSV periode ini
        </a>
      )}
    </div>
  );
}
