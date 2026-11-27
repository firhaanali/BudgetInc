import { Suspense } from "react";
import { connection } from "next/server";
import { deleteRecurring, toggleRecurring } from "@/app/actions";
import { getRecurringOverview } from "@/lib/data";
import { formatDate, formatMonth } from "@/lib/format";
import { monthKey, wibParts } from "@/lib/time";
import { Money, PageLoading, PageTitle } from "@/components/ui";
import { RecurringForm } from "@/components/recurring-form";

const KIND_LABEL = { installment: "Cicilan", subscription: "Langganan", bill: "Tagihan" } as const;

export default function RecurringPage() {
  return (
    <>
      <PageTitle sub="Cicilan, langganan, kos — tercatat otomatis tiap tanggal potong">Rutin</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <RecurringList />
      </Suspense>
    </>
  );
}

async function RecurringList() {
  await connection();
  const now = new Date();
  const items = await getRecurringOverview(now);
  const { year, month } = wibParts(now);
  const monthlyTotal = items.filter((i) => i.r.active).reduce((s, i) => s + i.r.amount, 0);

  return (
    <div className="space-y-4">
      {items.length > 0 && (
        <div className="card flex items-baseline justify-between">
          <span className="text-sm text-muted">Total per bulan</span>
          <Money value={monthlyTotal} className="text-lg font-semibold" />
        </div>
      )}

      {items.map(({ r, next, progress }) => (
        <article key={r.id} className={`card space-y-2 ${r.active ? "" : "opacity-60"}`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium">{r.name}</p>
              <p className="text-xs text-muted">
                {KIND_LABEL[r.kind]} · tiap tgl {r.day_of_month} · {r.category}
                {!r.active && " · dijeda"}
              </p>
            </div>
            <Money value={r.amount} className="font-semibold" />
          </div>

          {progress && (
            <div className="text-sm">
              <div className="h-1.5 rounded-full bg-soft">
                <div className="h-1.5 rounded-full bg-accent" style={{ width: `${(progress.paid / progress.total) * 100}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-muted">
                {progress.paid}/{progress.total} kali · sisa {progress.remaining}× (<Money value={progress.remainingAmount} />) · lunas{" "}
                {formatMonth(new Date(`${r.end_month}T12:00:00+07:00`))}
              </p>
            </div>
          )}
          {next && <p className="text-xs text-muted">Potongan berikutnya: {formatDate(next)}</p>}
          {!next && r.active && <p className="text-xs text-muted">Tidak ada potongan lagi</p>}

          <div className="flex gap-2 pt-1 text-sm">
            <form action={toggleRecurring}>
              <input type="hidden" name="id" value={r.id} />
              <button className="btn-ghost px-3 py-1.5">{r.active ? "Jeda" : "Aktifkan"}</button>
            </form>
            <form action={deleteRecurring}>
              <input type="hidden" name="id" value={r.id} />
              <button className="btn-ghost px-3 py-1.5 text-expense">Hapus</button>
            </form>
          </div>
        </article>
      ))}

      <RecurringForm currentMonth={monthKey(year, month)} />
    </div>
  );
}
