import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getDashboard, getNeedsReview } from "@/lib/data";
import { formatDate, formatPeriod } from "@/lib/format";
import { Money, PageLoading, Section, TxRow } from "@/components/ui";
import { QuickAdd } from "@/components/quick-add";

export default function HomePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  await connection();
  const [d, review] = await Promise.all([getDashboard(), getNeedsReview()]);
  const setBalances = d.accounts.filter((b) => b.kind === "cash" && b.balance !== null);
  const billsByAccount = new Map<string, { amount: number; due: Date }>();
  for (const b of d.bills) {
    const cur = billsByAccount.get(b.account);
    billsByAccount.set(b.account, { amount: (cur?.amount ?? 0) + b.amount, due: cur?.due ?? b.due });
  }
  const totalBalance = setBalances.reduce((s, b) => s + b.balance!, 0);

  const reviewIds = new Set(review.map((t) => t.id));
  const recent = d.recent.filter((t) => !reviewIds.has(t.id));
  const day = Math.min(Math.ceil(d.elapsedDays), Math.round(d.totalDays));
  const used = d.income > 0 ? Math.min(1, (d.expense + d.invested) / d.income) : 0;
  const today = Math.min(1, d.elapsedDays / d.totalDays);

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm text-muted">{setBalances.length ? "Saldo semua rekening" : "Sisa uang periode ini"}</p>
        <Money value={setBalances.length ? totalBalance : d.balance} className="mt-1 block text-[40px] leading-tight font-semibold tracking-tight" />
        {setBalances.length > 0 ? (
          <Link href="/atur#rekening" className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            {setBalances.map((b) => (
              <span key={b.name} className="flex justify-between gap-2">
                <span className="truncate text-muted">{b.name}</span>
                <Money value={b.balance!} />
              </span>
            ))}
          </Link>
        ) : (
          <Link href="/atur#rekening" className="mt-1 inline-block text-sm text-accent">Isi saldo rekening</Link>
        )}
        {[...billsByAccount.entries()].map(([name, b]) => (
          <p key={name} className="mt-2 text-sm text-muted">
            Tagihan {name} <Money value={b.amount} className="text-ink" />, jatuh tempo {formatDate(b.due)}
          </p>
        ))}

        <div className="relative mt-6 h-2 rounded-full bg-soft" aria-hidden>
          <div className="h-2 rounded-full bg-ink/80" style={{ width: `${used * 100}%` }} />
          <div className="absolute -top-1 h-4 w-0.5 rounded-full bg-accent" style={{ left: `calc(${today * 100}% - 1px)` }} />
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted tabular-nums">
          <span>{formatPeriod(d.period)} · hari ke-{day}</span>
          <span>Terpakai {Math.round(used * 100)}%</span>
        </div>

        <dl className={`mt-4 grid gap-4 border-t border-line pt-4 text-sm ${d.invested > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
          <div>
            <dt className="text-muted">Masuk</dt>
            <dd><Money value={d.income} /></dd>
          </div>
          <div>
            <dt className="text-muted">Keluar</dt>
            <dd><Money value={d.expense} /></dd>
          </div>
          {d.invested > 0 && (
            <div>
              <dt className="text-muted">Investasi</dt>
              <dd><Money value={d.invested} /></dd>
            </div>
          )}
        </dl>
      </header>

      <QuickAdd />

      {review.length > 0 && (
        <Section title="Perlu dilengkapi">
          <div className="card divide-y divide-line py-0">{review.map((t) => <TxRow key={t.id} tx={t} showDay />)}</div>
        </Section>
      )}

      <Section title="Terbaru" action={<Link href="/transactions" className="text-sm text-accent">Riwayat</Link>}>
        {recent.length === 0 ? (
          <p className="text-sm text-muted">Belum ada transaksi di periode ini</p>
        ) : (
          <div className="card divide-y divide-line py-0">{recent.map((t) => <TxRow key={t.id} tx={t} showDay />)}</div>
        )}
      </Section>
    </div>
  );
}
