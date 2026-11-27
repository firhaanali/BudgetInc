import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getDashboard } from "@/lib/data";
import { formatDate, formatPeriod } from "@/lib/format";
import { Money, PageLoading, PageTitle, TxRow } from "@/components/ui";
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
  const d = await getDashboard();
  const topCategories = d.categories.slice(0, 5);
  const maxCat = topCategories[0]?.amount ?? 1;

  return (
    <div className="space-y-4">
      <PageTitle sub={`Periode ${formatPeriod(d.period)} · ${Math.ceil(d.remainingDays)} hari lagi`}>
        Beranda
      </PageTitle>

      <section className="card">
        <p className="text-sm text-muted">Sisa uang periode ini</p>
        <Money value={d.balance} className="mt-1 block text-4xl font-semibold tracking-tight" />
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-muted">Pemasukan</p>
            <Money value={d.income} signed="income" className="font-medium" />
          </div>
          <div>
            <p className="text-muted">Pengeluaran</p>
            <Money value={d.expense} signed="expense" className="font-medium" />
          </div>
        </div>
      </section>

      <QuickAdd />

      {!d.hasSalary && (
        <Link href="/settings" className="card block text-sm">
          Isi nominal gaji di <span className="font-medium text-accent">Atur</span> supaya estimasi tabungan bisa dihitung.
        </Link>
      )}

      <section className="card space-y-3">
        <h2 className="font-semibold">Perkiraan</h2>
        <Row label="Sisa di akhir periode ini" value={d.projectedEnd} hint={`Rata-rata harian ${fmt(d.dailyPace)} + potongan rutin ${fmt(d.fixedRemaining)}`} />
        <div className="border-t border-line" />
        <Row
          label={`Tabungan periode depan (mulai ${formatDate(d.next.period.start)})`}
          value={d.next.savings}
          hint={`Gaji ${fmt(d.next.salary)} − rutin ${fmt(d.next.fixed)} − harian ${fmt(d.next.variable)}${d.next.variableFromHistory ? " (rata-rata 3 periode)" : " (dari pola periode ini)"}`}
        />
      </section>

      {d.upcoming.length > 0 && (
        <section className="card">
          <h2 className="mb-2 font-semibold">Potongan 14 hari ke depan</h2>
          <ul className="divide-y divide-line">
            {d.upcoming.map(({ r, due }) => (
              <li key={r.id} className="flex justify-between py-2.5 text-sm">
                <span>{r.name} <span className="text-muted">· {formatDate(due)}</span></span>
                <Money value={r.amount} signed="expense" />
              </li>
            ))}
          </ul>
        </section>
      )}

      {topCategories.length > 0 && (
        <section className="card">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">Pengeluaran per kategori</h2>
            <Link href="/insights" className="text-sm text-accent">Detail</Link>
          </div>
          <ul className="space-y-3">
            {topCategories.map((c) => (
              <li key={c.name} className="text-sm">
                <div className="flex justify-between">
                  <span>{c.name}</span>
                  <Money value={c.amount} />
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-soft">
                  <div className="h-1.5 rounded-full bg-expense" style={{ width: `${(c.amount / maxCat) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">Terbaru</h2>
          <Link href="/transactions" className="text-sm text-accent">Semua</Link>
        </div>
        {d.recent.length === 0 ? (
          <p className="py-4 text-sm text-muted">Belum ada transaksi di periode ini.</p>
        ) : (
          <div className="divide-y divide-line">{d.recent.map((t) => <TxRow key={t.id} tx={t} />)}</div>
        )}
      </section>
    </div>
  );
}

const fmt = (n: number) => "Rp" + Math.round(n).toLocaleString("id-ID");

function Row({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm">{label}</p>
        <Money value={value} className={`font-semibold ${value < 0 ? "text-expense" : ""}`} />
      </div>
      <p className="mt-0.5 text-xs text-muted">{hint}</p>
    </div>
  );
}
