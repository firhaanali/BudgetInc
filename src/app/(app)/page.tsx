import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getDashboard, getNeedsReview } from "@/lib/data";
import { getAccountBalances } from "@/lib/accounts";
import { formatDate, formatPeriod } from "@/lib/format";
import { Money, PageLoading, Section, TxRow } from "@/components/ui";
import { QuickAdd } from "@/components/quick-add";

export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection();
  const [d, review, balances, sp] = await Promise.all([getDashboard(), getNeedsReview(), getAccountBalances(), searchParams]);
  const setBalances = balances.filter((b) => b.balance !== null);
  const totalBalance = setBalances.reduce((s, b) => s + b.balance!, 0);

  const day = Math.min(Math.ceil(d.elapsedDays), Math.round(d.totalDays));
  const used = d.income > 0 ? Math.min(1, (d.expense + d.invested) / d.income) : 0;
  const today = Math.min(1, d.elapsedDays / d.totalDays);

  const pick = (name: unknown) => d.categories.find((c) => c.name === name)?.name;
  const selected = pick(sp.cat) ?? pick("Makan & Minum") ?? d.categories[0]?.name;
  const series = d.trend.map((p) => ({
    start: p.start,
    amount: p.categories.find((c) => c.name === selected)?.amount ?? 0,
  }));
  const max = Math.max(1, ...series.map((s) => s.amount));
  const current = series.at(-1)!.amount;
  // The current period is still running, so compare against the average of past periods, not the last one.
  const past = series.slice(0, -1).filter((s) => s.amount > 0);
  const average = past.length ? past.reduce((sum, s) => sum + s.amount, 0) / past.length : null;
  const maxCat = d.categories[0]?.amount ?? 1;

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm text-muted">{formatPeriod(d.period)}</p>
        <Money value={d.balance} className="mt-1 block text-[40px] leading-tight font-semibold tracking-tight" />
        <p className="text-sm text-muted">Sisa uang periode ini</p>

        <div className="relative mt-5 h-2 rounded-full bg-soft" aria-hidden>
          <div className="h-2 rounded-full bg-ink/80" style={{ width: `${used * 100}%` }} />
          <div className="absolute -top-1 h-4 w-0.5 rounded-full bg-accent" style={{ left: `calc(${today * 100}% - 1px)` }} />
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted tabular-nums">
          <span>Terpakai {Math.round(used * 100)}%</span>
          <span>Hari ke-{day} dari {Math.round(d.totalDays)} · gajian {formatDate(d.period.end)}</span>
        </div>

        <dl className={`mt-5 grid gap-4 border-t border-line pt-4 text-sm ${d.invested > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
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

      <Section
        title="Rekening"
        action={<Link href="/otomatis#rekening" className="text-sm text-accent">{setBalances.length ? "Atur" : "Atur saldo"}</Link>}
      >
        {setBalances.length === 0 ? (
          <p className="text-sm text-muted">Isi saldo tiap rekening sekali, selanjutnya bergerak otomatis</p>
        ) : (
          <div className="card divide-y divide-line py-0">
            {setBalances.map((b) => (
              <div key={b.name} className="flex h-12 items-center justify-between text-sm">
                <span>{b.name}</span>
                <Money value={b.balance!} />
              </div>
            ))}
            <div className="flex h-12 items-center justify-between text-sm font-medium">
              <span>Total</span>
              <Money value={totalBalance} />
            </div>
          </div>
        )}
      </Section>

      <Section title="Perkiraan">
        <div className="card divide-y divide-line py-0">
          <Estimate label="Akhir periode ini" value={d.projectedEnd} />
          {d.hasSalary ? (
            <Estimate label="Tabungan periode depan" value={d.next.savings} note="Gaji − potongan rutin − perkiraan belanja" />
          ) : (
            <Link href="/otomatis" className="flex h-14 items-center justify-between text-sm">
              <span>Tabungan periode depan</span>
              <span className="text-accent">Isi gaji dulu</span>
            </Link>
          )}
        </div>
      </Section>

      {d.categories.length > 0 && selected && (
        <Section title="Pengeluaran per kategori">
          <div className="card">
            <p className="text-sm">{selected}</p>
            <p className="mt-1 flex items-baseline gap-2">
              <Money value={current} className="text-2xl font-semibold tracking-tight" />
              {average !== null && (
                <span className="text-xs text-muted">rata-rata <Money value={average} /> per periode</span>
              )}
            </p>
            <div className="mt-5 flex h-28 items-end gap-2">
              {series.map((s, i) => (
                <div key={i} className="flex h-full flex-1 flex-col justify-end gap-2">
                  <div
                    className={`rounded ${i === series.length - 1 ? "bg-accent" : "bg-soft"}`}
                    style={{ height: `${Math.max(3, (s.amount / max) * 100)}%` }}
                  />
                  <span className="text-center font-mono text-[10px] text-muted">{formatDate(s.start).split(" ")[1]}</span>
                </div>
              ))}
            </div>

            <ul className="mt-5 border-t border-line pt-1">
              {d.categories.map((c) => (
                <li key={c.name}>
                  <Link href={`/?cat=${encodeURIComponent(c.name)}`} scroll={false} className="block py-2 text-sm">
                    <div className="flex justify-between">
                      <span className={c.name === selected ? "font-medium" : ""}>{c.name}</span>
                      <Money value={c.amount} className="text-muted" />
                    </div>
                    <div className="mt-1.5 h-1 rounded-full bg-soft">
                      <div className={`h-1 rounded-full ${c.name === selected ? "bg-accent" : "bg-ink/30"}`} style={{ width: `${(c.amount / maxCat) * 100}%` }} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      )}

      <Section title="Terbaru" action={<Link href="/transactions" className="text-sm text-accent">Semua</Link>}>
        {d.recent.length === 0 ? (
          <p className="text-sm text-muted">Belum ada transaksi di periode ini</p>
        ) : (
          <div className="card divide-y divide-line py-0">{d.recent.map((t) => <TxRow key={t.id} tx={t} showDay />)}</div>
        )}
      </Section>
    </div>
  );
}

function Estimate({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 py-3">
      <div>
        <p className="text-sm">{label}</p>
        {note && <p className="text-xs text-muted">{note}</p>}
      </div>
      <Money value={value} className={`font-medium ${value < 0 ? "text-expense" : ""}`} />
    </div>
  );
}
